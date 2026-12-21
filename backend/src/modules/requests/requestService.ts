/**
 * Emergency request lifecycle.
 *
 *   CREATED ─▶ OFFERED ─(accept)─▶ ACCEPTED ─▶ EN_ROUTE ─▶ ARRIVED ─▶ [TRANSPORTING] ─▶ COMPLETED
 *                 │  ▲
 *     reject/expire└──┘ next candidate          any non-final state ─(cancel)─▶ CANCELLED
 *                 └── no candidates left ─▶ NO_PROVIDER
 *
 * Offers go to ONE provider at a time, in Dijkstra-ETA order. Acceptance runs
 * inside a database transaction and is additionally protected by unique
 * indexes, so two providers can never both accept the same request and a unit
 * can never hold two active assignments.
 */
import crypto from 'node:crypto';
import { config } from '../../config';
import { getDb, nowIso, parseJson, type Row } from '../../db/database';
import type { LatLng } from '../../algorithms/geo';
import type { AuthUser } from '../auth/authService';
import { sha256, randomToken } from '../auth/authService';
import { routingEngine } from '../../services/routingEngine';
import { audit } from '../../services/audit';
import { domainEvents } from '../../services/events';
import { notify, notifyOrgStaff } from '../../services/notifications';
import { realtime } from '../../sockets/realtime';
import { AppError, badRequest, conflict, forbidden, notFound } from '../../utils/http';
import { getCategory, matchProviders, rankDestinationHospitals, serialiseMatch, mapCategory } from '../matching/matchingService';
import { getTrackingSnapshot, recordRoute, startTracking, stopTracking } from '../tracking/trackingService';

export type RequestStatus = 'CREATED' | 'OFFERED' | 'ACCEPTED' | 'EN_ROUTE' | 'ARRIVED' | 'TRANSPORTING' | 'COMPLETED' | 'CANCELLED' | 'NO_PROVIDER';
const FINAL: RequestStatus[] = ['COMPLETED', 'CANCELLED', 'NO_PROVIDER'];
const ACTIVE_ASSIGNED: RequestStatus[] = ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'TRANSPORTING'];

interface StoredCandidate {
  key: string;
  kind: 'UNIT' | 'FACILITY';
  id: number;
  orgId: number;
  name: string;
  etaSeconds: number;
  distanceM: number;
}

export interface CreateRequestInput {
  categoryCode: string;
  location: LatLng;
  address?: string | null;
  description: string;
  capabilities: string[];
  specialty?: string | null;
  preferredKey?: string | null;
  contactPhone?: string | null;
  guest?: { name: string; phone: string } | null;
}

export interface Viewer {
  user: AuthUser | null;
  guestToken?: string | null;
}

const offerTimers = new Map<number, NodeJS.Timeout>();

function publicCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  return 'RL-' + [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

function event(requestId: number, actor: number | null, action: string, message: string, extra: Record<string, unknown> = {}) {
  audit(actor, action, 'request', requestId, { message, ...extra });
}

function getRequestRow(id: number): Row {
  const r = getDb().get('SELECT * FROM emergency_requests WHERE id = ?', [id]);
  if (!r) throw notFound('Emergency request');
  return r;
}

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

export function createRequest(input: CreateRequestInput, user: AuthUser | null) {
  const db = getDb();
  if (user && user.role !== 'USER') throw forbidden('Emergency requests are created from a personal (user) account or as a guest');
  if (!user && !input.guest) throw badRequest('Guest requests need a name and phone number');
  if (user) {
    const active = db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM emergency_requests WHERE user_id = ? AND status NOT IN ('COMPLETED','CANCELLED','NO_PROVIDER')`,
      [user.id],
    )!.n;
    if (active >= 3) throw conflict('You already have 3 active requests. Cancel or complete one before creating another.');
  }

  const category = getCategory(input.categoryCode);
  const match = matchProviders({
    categoryCode: category.code,
    location: input.location,
    capabilities: input.capabilities,
    specialty: input.specialty,
  });

  let ranked = match.ranked;
  if (input.preferredKey) {
    const idx = ranked.findIndex((r) => r.candidate.key === input.preferredKey);
    if (idx > 0) ranked = [ranked[idx], ...ranked.slice(0, idx), ...ranked.slice(idx + 1)];
  }
  const candidates: StoredCandidate[] = ranked.slice(0, config.dispatch.maxOfferRounds).map((r) => ({
    key: r.candidate.key,
    kind: r.candidate.kind,
    id: r.candidate.id,
    orgId: r.candidate.orgId,
    name: r.candidate.name,
    etaSeconds: Math.round(r.route.durationS),
    distanceM: Math.round(r.route.distanceM),
  }));

  const guestToken = user ? null : randomToken(24);
  const id = db.tx(() =>
    db.run(
      `INSERT INTO emergency_requests (public_code, user_id, guest_name, guest_phone, guest_token_hash, contact_phone, category_code, description,
          required_capabilities_json, required_specialty, lat, lng, address, status, preferred_target_key, candidates_json, traffic_snapshot_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CREATED', ?, ?, ?)`,
      [
        publicCode(), user?.id ?? null, input.guest?.name ?? null, input.guest?.phone ?? null, guestToken ? sha256(guestToken) : null,
        input.contactPhone ?? user?.phone ?? input.guest?.phone ?? null, category.code, input.description,
        JSON.stringify(input.capabilities), input.specialty ?? null, input.location.lat, input.location.lng, input.address ?? null,
        input.preferredKey ?? null, JSON.stringify(candidates), routingEngine.trafficSnapshotId,
      ],
    ).lastInsertRowid,
  );
  event(id, user?.id ?? null, 'REQUEST_CREATED', `${category.name} request created`, { candidates: candidates.length });
  realtime.toAdmins('admin:activity', { type: 'REQUEST_CREATED', requestId: id, category: category.code, at: nowIso() });

  offerNext(id, user?.id ?? null);
  return { request: getRequestView(id, { user, guestToken }), guestToken, match: serialiseMatch(match, false) };
}

// ---------------------------------------------------------------------------
// Offers
// ---------------------------------------------------------------------------

function scheduleExpiry(offerId: number, expiresAt: string) {
  clearTimeout(offerTimers.get(offerId));
  const delay = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const t = setTimeout(() => expireOffer(offerId), delay);
  t.unref?.();
  offerTimers.set(offerId, t);
}

function candidateStillEligible(c: StoredCandidate): boolean {
  const db = getDb();
  const org = db.get('SELECT verification_status, availability_status FROM provider_organizations WHERE id = ?', [c.orgId]);
  if (!org || org.verification_status !== 'VERIFIED' || org.availability_status !== 'AVAILABLE') return false;
  if (c.kind === 'UNIT') {
    const u = db.get(
      `SELECT status, EXISTS (SELECT 1 FROM service_assignments a WHERE a.unit_id = u.id AND a.status = 'ACTIVE') AS busy FROM emergency_units u WHERE id = ?`,
      [c.id],
    );
    return !!u && u.status === 'AVAILABLE' && !u.busy;
  }
  const f = db.get('SELECT status FROM facilities WHERE id = ?', [c.id]);
  return !!f && f.status === 'OPEN';
}

/** Offer the request to the next eligible candidate, or mark it NO_PROVIDER. */
export function offerNext(requestId: number, actorUserId: number | null = null): void {
  const db = getDb();
  const result = db.tx(() => {
    const r = getRequestRow(requestId);
    if (!['CREATED', 'OFFERED'].includes(r.status)) return null;
    if (db.get(`SELECT 1 FROM request_offers WHERE request_id = ? AND status = 'PENDING'`, [requestId])) return null;
    const tried = new Set(db.all<{ org_id: number; unit_id: number | null; facility_id: number | null }>('SELECT org_id, unit_id, facility_id FROM request_offers WHERE request_id = ?', [requestId])
      .map((o) => (o.unit_id ? `unit:${o.unit_id}` : `facility:${o.facility_id}`)));
    const candidates = parseJson<StoredCandidate[]>(r.candidates_json, []);
    const next = candidates.find((c) => !tried.has(c.key) && candidateStillEligible(c));
    if (!next) {
      db.run(`UPDATE emergency_requests SET status = 'NO_PROVIDER', updated_at = ?, closed_at = ? WHERE id = ?`, [nowIso(), nowIso(), requestId]);
      return { kind: 'none' as const, request: r };
    }
    const expiresAt = new Date(Date.now() + config.dispatch.offerTimeoutSeconds * 1000).toISOString();
    const rank = tried.size + 1;
    const offerId = db.run(
      `INSERT INTO request_offers (request_id, org_id, unit_id, facility_id, rank, eta_seconds, distance_m, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [requestId, next.orgId, next.kind === 'UNIT' ? next.id : null, next.kind === 'FACILITY' ? next.id : null, rank, next.etaSeconds, next.distanceM, expiresAt],
    ).lastInsertRowid;
    db.run(`UPDATE emergency_requests SET status = 'OFFERED', updated_at = ? WHERE id = ?`, [nowIso(), requestId]);
    return { kind: 'offer' as const, request: r, offerId, candidate: next, expiresAt, rank };
  });
  if (!result) return;

  if (result.kind === 'none') {
    event(requestId, actorUserId, 'NO_PROVIDER', 'No eligible provider accepted the request');
    const msg = `No registered provider could accept right now. Please call ${config.emergencyNumbers[0]?.number ?? 'your local emergency number'} immediately.`;
    if (result.request.user_id) notify({ userId: result.request.user_id, requestId, type: 'NO_PROVIDER', title: 'No provider available', body: msg });
    broadcastRequest(requestId);
    return;
  }

  const { offerId, candidate, expiresAt, rank } = result;
  scheduleExpiry(offerId, expiresAt);
  event(requestId, actorUserId, 'OFFER_SENT', `Request sent to ${candidate.name} (option #${rank})`, { offerId, orgId: candidate.orgId });

  const offer = getOfferView(offerId);
  realtime.toOrg(candidate.orgId, 'offer:new', offer);
  notifyOrgStaff(candidate.orgId, { requestId, type: 'NEW_OFFER', title: 'New emergency request', body: `${offer.category.name} — respond within ${config.dispatch.offerTimeoutSeconds}s` }, ['OWNER', 'DISPATCHER', 'FACILITY_STAFF']);
  broadcastRequest(requestId);
}

/** Offer details for the provider who is being asked (includes incident location and route preview). */
export function getOfferView(offerId: number) {
  const db = getDb();
  const o = db.get(
    `SELECT o.*, r.public_code, r.description, r.required_capabilities_json, r.required_specialty, r.lat, r.lng, r.address, r.category_code, r.created_at AS request_created_at,
            u.call_sign, u.lat AS unit_lat, u.lng AS unit_lng, f.name AS facility_name, f.lat AS f_lat, f.lng AS f_lng
       FROM request_offers o JOIN emergency_requests r ON r.id = o.request_id
       LEFT JOIN emergency_units u ON u.id = o.unit_id LEFT JOIN facilities f ON f.id = o.facility_id WHERE o.id = ?`,
    [offerId],
  );
  if (!o) throw notFound('Offer');
  const category = getCategory(o.category_code);
  const incident = { lat: o.lat, lng: o.lng };
  const route = o.unit_id ? routingEngine.route({ lat: o.unit_lat, lng: o.unit_lng }, incident) : routingEngine.route(incident, { lat: o.f_lat, lng: o.f_lng });
  return {
    offerId: o.id,
    requestId: o.request_id,
    publicCode: o.public_code,
    status: o.status,
    category: { code: category.code, name: category.name, color: category.color, icon: category.icon },
    description: o.description,
    requiredCapabilities: parseJson<string[]>(o.required_capabilities_json, []),
    specialty: o.required_specialty,
    incident: { ...incident, address: o.address },
    unit: o.unit_id ? { id: o.unit_id, callSign: o.call_sign, lat: o.unit_lat, lng: o.unit_lng } : null,
    facility: o.facility_id ? { id: o.facility_id, name: o.facility_name, lat: o.f_lat, lng: o.f_lng } : null,
    rank: o.rank,
    etaSeconds: Math.round(route.found ? route.durationS : o.eta_seconds),
    distanceM: Math.round(route.found ? route.distanceM : o.distance_m),
    routeGeometry: route.geometry,
    offeredAt: o.offered_at,
    expiresAt: o.expires_at,
    requestCreatedAt: o.request_created_at,
  };
}

export function expireOffer(offerId: number): void {
  offerTimers.delete(offerId);
  const db = getDb();
  const o = db.get('SELECT * FROM request_offers WHERE id = ?', [offerId]);
  if (!o || o.status !== 'PENDING') return;
  const changed = db.run(`UPDATE request_offers SET status = 'EXPIRED', responded_at = ? WHERE id = ? AND status = 'PENDING'`, [nowIso(), offerId]).changes;
  if (!changed) return;
  event(o.request_id, null, 'OFFER_EXPIRED', 'Provider did not respond in time; trying the next option', { offerId, orgId: o.org_id });
  realtime.toOrg(o.org_id, 'offer:closed', { offerId, requestId: o.request_id, status: 'EXPIRED' });
  realtime.evictOrgFromRequest(o.org_id, o.request_id);
  offerNext(o.request_id);
}

function pendingOfferForOrg(requestId: number, orgId: number): Row {
  const o = getDb().get(`SELECT * FROM request_offers WHERE request_id = ? AND org_id = ? AND status = 'PENDING'`, [requestId, orgId]);
  if (!o) throw conflict('This request is no longer waiting for your response (it may have expired, been cancelled or accepted elsewhere).');
  return o;
}

export function acceptOffer(requestId: number, user: AuthUser) {
  const db = getDb();
  const orgId = user.staff!.orgId;
  const accepted = db.tx(() => {
    const r = getRequestRow(requestId);
    const offer = pendingOfferForOrg(requestId, orgId);
    if (offer.expires_at < nowIso()) {
      // Treat as expired; outside the transaction we move on to the next provider.
      return { expired: true as const, offerId: offer.id };
    }
    if (r.status !== 'OFFERED') throw conflict(`Request is ${r.status.toLowerCase()} and can no longer be accepted`);
    if (offer.unit_id) {
      const unit = db.get('SELECT status FROM emergency_units WHERE id = ?', [offer.unit_id]);
      if (!unit || unit.status !== 'AVAILABLE') throw conflict('The offered unit is no longer available. Reject the request so it moves to the next provider.');
    }
    const ts = nowIso();
    // Conditional update: only one caller can move this offer out of PENDING.
    const changed = db.run(`UPDATE request_offers SET status = 'ACCEPTED', responded_at = ?, responded_by = ? WHERE id = ? AND status = 'PENDING'`, [ts, user.id, offer.id]).changes;
    if (changed !== 1) throw conflict('This offer was already handled');
    let assignmentId: number;
    try {
      assignmentId = db.run(
        `INSERT INTO service_assignments (request_id, offer_id, org_id, unit_id, facility_id, accepted_by) VALUES (?, ?, ?, ?, ?, ?)`,
        [requestId, offer.id, orgId, offer.unit_id, offer.facility_id, user.id],
      ).lastInsertRowid;
    } catch (err) {
      if (String((err as Error).message).includes('UNIQUE')) throw conflict('This request or unit already has an active assignment');
      throw err;
    }
    if (offer.unit_id) db.run(`UPDATE emergency_units SET status = 'DISPATCHED', updated_at = ? WHERE id = ?`, [ts, offer.unit_id]);
    db.run(`UPDATE emergency_requests SET status = 'ACCEPTED', accepted_at = ?, updated_at = ? WHERE id = ?`, [ts, ts, requestId]);
    return { expired: false as const, offerId: offer.id, assignmentId, request: r, unitId: offer.unit_id as number | null, facilityId: offer.facility_id as number | null };
  });

  if (accepted.expired) {
    expireOffer(accepted.offerId);
    throw new AppError(410, 'OFFER_EXPIRED', 'The response window for this request has passed. It has moved to the next provider.');
  }
  clearTimeout(offerTimers.get(accepted.offerId));
  offerTimers.delete(accepted.offerId);

  const category = getCategory(accepted.request.category_code);
  const incident = { lat: accepted.request.lat, lng: accepted.request.lng };

  // Second leg: suggest a destination hospital based on declared capability + road travel time.
  if (category.needsDestination && accepted.unitId) {
    const hospitals = rankDestinationHospitals(incident, accepted.request.required_specialty);
    const best = hospitals.ranked[0];
    if (best) {
      db.run('UPDATE service_assignments SET destination_facility_id = ?, destination_reason = ? WHERE id = ?', [best.candidate.id, best.reason, accepted.assignmentId]);
      recordRoute(requestId, 'INCIDENT_TO_HOSPITAL_PLAN', incident, best.candidate.position, best.route, 'ACCEPTED');
    }
  }
  if (accepted.facilityId) {
    const f = db.get('SELECT lat, lng FROM facilities WHERE id = ?', [accepted.facilityId])!;
    const route = routingEngine.route(incident, { lat: f.lat, lng: f.lng });
    recordRoute(requestId, 'USER_TO_FACILITY', incident, { lat: f.lat, lng: f.lng }, route, 'ACCEPTED');
  }

  const orgName = user.staff!.orgName;
  event(requestId, user.id, 'REQUEST_ACCEPTED', `Accepted by ${orgName}`, { assignmentId: accepted.assignmentId, orgId });
  if (accepted.request.user_id) {
    notify({ userId: accepted.request.user_id, requestId, type: 'ACCEPTED', title: 'Help is on the way', body: `${orgName} accepted your request.` });
  }
  realtime.toOrg(orgId, 'offer:closed', { offerId: accepted.offerId, requestId, status: 'ACCEPTED' });
  if (accepted.unitId) {
    realtime.toOrg(orgId, 'unit:updated', { unitId: accepted.unitId, status: 'DISPATCHED' });
    startTracking(accepted.assignmentId, 'ACCEPTED');
  }
  broadcastRequest(requestId);
  return getRequestView(requestId, { user });
}

export function rejectOffer(requestId: number, user: AuthUser, reason: string | null) {
  const db = getDb();
  const offer = db.tx(() => {
    const o = pendingOfferForOrg(requestId, user.staff!.orgId);
    db.run(`UPDATE request_offers SET status = 'REJECTED', responded_at = ?, responded_by = ?, reason = ? WHERE id = ? AND status = 'PENDING'`, [nowIso(), user.id, reason, o.id]);
    return o;
  });
  clearTimeout(offerTimers.get(offer.id));
  offerTimers.delete(offer.id);
  event(requestId, user.id, 'OFFER_REJECTED', `${user.staff!.orgName} declined; trying the next option`, { offerId: offer.id, reason });
  realtime.toOrg(offer.org_id, 'offer:closed', { offerId: offer.id, requestId, status: 'REJECTED' });
  realtime.evictOrgFromRequest(offer.org_id, requestId);
  offerNext(requestId, user.id);
  return { offerId: offer.id, status: 'REJECTED' };
}

// ---------------------------------------------------------------------------
// Status updates & cancellation
// ---------------------------------------------------------------------------

const TRANSITIONS: Record<'UNIT' | 'FACILITY', Partial<Record<RequestStatus, RequestStatus[]>>> = {
  UNIT: {
    ACCEPTED: ['EN_ROUTE', 'ARRIVED'],
    EN_ROUTE: ['ARRIVED'],
    ARRIVED: ['TRANSPORTING', 'COMPLETED'],
    TRANSPORTING: ['COMPLETED'],
  },
  FACILITY: {
    ACCEPTED: ['ARRIVED', 'COMPLETED'],
    ARRIVED: ['COMPLETED'],
  },
};

const STATUS_MESSAGES: Partial<Record<RequestStatus, string>> = {
  EN_ROUTE: 'Responder is on the way',
  ARRIVED: 'Responder has arrived at the location',
  TRANSPORTING: 'Patient is being transported to the destination facility',
  COMPLETED: 'Request completed',
};

/** Change status; `user` null means a system transition (e.g. automatic arrival detection). */
export function updateStatus(requestId: number, next: RequestStatus, user: AuthUser | null, note?: string | null) {
  const db = getDb();
  const r = getRequestRow(requestId);
  const a = db.get(`SELECT * FROM service_assignments WHERE request_id = ? AND status = 'ACTIVE'`, [requestId]);
  if (!a) throw conflict('This request has no active assignment');
  if (user) {
    const staff = user.staff;
    if (!staff || staff.orgId !== a.org_id) throw forbidden('Only the assigned provider can update this request');
    if (staff.staffRole === 'DRIVER') {
      const unit = db.get('SELECT driver_user_id FROM emergency_units WHERE id = ?', [a.unit_id]);
      if (!unit || unit.driver_user_id !== user.id) throw forbidden('Drivers can only update requests for their own unit');
    }
  }
  const mode = a.unit_id ? 'UNIT' : 'FACILITY';
  const allowed = TRANSITIONS[mode][r.status as RequestStatus] ?? [];
  if (!allowed.includes(next)) throw conflict(`Cannot change status from ${r.status} to ${next}`);
  if (next === 'TRANSPORTING' && !getCategory(r.category_code).needsDestination) throw conflict('This service type does not transport to a facility');

  const ts = nowIso();
  db.tx(() => {
    db.run('UPDATE emergency_requests SET status = ?, updated_at = ?, closed_at = ? WHERE id = ?', [next, ts, next === 'COMPLETED' ? ts : null, requestId]);
    if (next === 'ARRIVED') db.run('UPDATE service_assignments SET arrived_at = COALESCE(arrived_at, ?) WHERE id = ?', [ts, a.id]);
    if (next === 'TRANSPORTING' && !a.destination_facility_id) {
      const best = rankDestinationHospitals({ lat: r.lat, lng: r.lng }, r.required_specialty).ranked[0];
      if (!best) throw conflict('No suitable verified hospital is currently available as a destination');
      db.run('UPDATE service_assignments SET destination_facility_id = ?, destination_reason = ? WHERE id = ?', [best.candidate.id, best.reason, a.id]);
    }
    if (next === 'COMPLETED') {
      db.run(`UPDATE service_assignments SET status = 'COMPLETED', completed_at = ? WHERE id = ?`, [ts, a.id]);
      if (a.unit_id) db.run(`UPDATE emergency_units SET status = 'AVAILABLE', updated_at = ? WHERE id = ?`, [ts, a.unit_id]);
    }
  });

  event(requestId, user?.id ?? null, `STATUS_${next}`, (STATUS_MESSAGES[next] ?? next) + (user ? '' : ' (detected automatically from location)'), { note });
  if (r.user_id) notify({ userId: r.user_id, requestId, type: `STATUS_${next}`, title: STATUS_MESSAGES[next] ?? next, body: note ?? '' });

  if (a.unit_id) {
    if (next === 'TRANSPORTING') startTracking(a.id, 'TRANSPORT_STARTED');
    if (next === 'COMPLETED') {
      stopTracking(a.unit_id);
      realtime.toOrg(a.org_id, 'unit:updated', { unitId: a.unit_id, status: 'AVAILABLE' });
    }
  }
  broadcastRequest(requestId);
  return getRequestView(requestId, { user });
}

export function cancelRequest(requestId: number, viewer: Viewer, reason: string | null) {
  const db = getDb();
  const r = getRequestRow(requestId);
  const access = resolveAccess(r, viewer);
  if (access !== 'OWNER' && access !== 'ADMIN') throw forbidden('Only the person who made the request (or an administrator) can cancel it');
  if (FINAL.includes(r.status)) throw conflict(`Request is already ${r.status.toLowerCase()}`);
  if (r.status === 'TRANSPORTING') throw conflict('A request cannot be cancelled while the patient is being transported. Contact the provider directly.');

  const ts = nowIso();
  const { offer, assignment } = db.tx(() => {
    const offer = db.get(`SELECT * FROM request_offers WHERE request_id = ? AND status = 'PENDING'`, [requestId]);
    if (offer) db.run(`UPDATE request_offers SET status = 'WITHDRAWN', responded_at = ? WHERE id = ?`, [ts, offer.id]);
    const assignment = db.get(`SELECT * FROM service_assignments WHERE request_id = ? AND status = 'ACTIVE'`, [requestId]);
    if (assignment) {
      db.run(`UPDATE service_assignments SET status = 'CANCELLED', completed_at = ? WHERE id = ?`, [ts, assignment.id]);
      if (assignment.unit_id) db.run(`UPDATE emergency_units SET status = 'AVAILABLE', updated_at = ? WHERE id = ?`, [ts, assignment.unit_id]);
    }
    db.run(`UPDATE emergency_requests SET status = 'CANCELLED', cancel_reason = ?, updated_at = ?, closed_at = ? WHERE id = ?`, [reason, ts, ts, requestId]);
    return { offer, assignment };
  });

  if (offer) {
    clearTimeout(offerTimers.get(offer.id));
    offerTimers.delete(offer.id);
    realtime.toOrg(offer.org_id, 'offer:closed', { offerId: offer.id, requestId, status: 'WITHDRAWN' });
  }
  if (assignment) {
    if (assignment.unit_id) {
      stopTracking(assignment.unit_id);
      realtime.toOrg(assignment.org_id, 'unit:updated', { unitId: assignment.unit_id, status: 'AVAILABLE' });
    }
    notifyOrgStaff(assignment.org_id, { requestId, type: 'CANCELLED', title: 'Request cancelled', body: reason ?? 'The requester cancelled.' });
  }
  event(requestId, viewer.user?.id ?? null, 'REQUEST_CANCELLED', `Request cancelled${reason ? `: ${reason}` : ''}`);
  broadcastRequest(requestId);
  return getRequestView(requestId, viewer);
}

// Automatic transitions from location tracking ------------------------------

domainEvents.onEvent('unit:moving', ({ requestId }) => {
  const r = getDb().get('SELECT status FROM emergency_requests WHERE id = ?', [requestId]);
  if (r?.status === 'ACCEPTED') {
    try {
      updateStatus(requestId, 'EN_ROUTE', null);
    } catch {
      /* raced with a manual update */
    }
  }
});

domainEvents.onEvent('unit:arrived', ({ requestId, phase }) => {
  const r = getDb().get('SELECT status, user_id FROM emergency_requests WHERE id = ?', [requestId]);
  if (!r) return;
  if (phase === 'TO_INCIDENT' && (r.status === 'EN_ROUTE' || r.status === 'ACCEPTED')) {
    try {
      updateStatus(requestId, 'ARRIVED', null);
    } catch {
      /* ignore */
    }
  } else if (phase === 'TO_DESTINATION') {
    event(requestId, null, 'DESTINATION_REACHED', 'Unit reached the destination facility');
    if (r.user_id) notify({ userId: r.user_id, requestId, type: 'DESTINATION_REACHED', title: 'Arrived at the destination facility' });
    broadcastRequest(requestId);
  }
});

// ---------------------------------------------------------------------------
// Access control & views
// ---------------------------------------------------------------------------

export type Access = 'OWNER' | 'PROVIDER' | 'ADMIN' | null;

export function resolveAccess(r: Row, viewer: Viewer): Access {
  const u = viewer.user;
  if (u?.role === 'ADMIN') return 'ADMIN';
  if (u && r.user_id === u.id) return 'OWNER';
  if (!r.user_id && viewer.guestToken && r.guest_token_hash === sha256(viewer.guestToken)) return 'OWNER';
  if (u?.staff) {
    // Only the provider currently being asked, or the one that accepted, may see the request (and its location).
    const linked = getDb().get(
      `SELECT 1 FROM request_offers WHERE request_id = ? AND org_id = ? AND status IN ('PENDING','ACCEPTED')`,
      [r.id, u.staff.orgId],
    );
    if (linked) return 'PROVIDER';
  }
  return null;
}

export function assertAccess(requestId: number, viewer: Viewer): { row: Row; access: Exclude<Access, null> } {
  const row = getRequestRow(requestId);
  const access = resolveAccess(row, viewer);
  if (!access) throw forbidden('You are not allowed to view this request');
  return { row, access };
}

function timeline(requestId: number) {
  return getDb()
    .all(`SELECT action, details_json, created_at FROM audit_logs WHERE entity_type = 'request' AND entity_id = ? ORDER BY id`, [String(requestId)])
    .map((e) => ({ action: e.action, message: parseJson<{ message?: string }>(e.details_json, {}).message ?? e.action, at: e.created_at }));
}

export function getRequestView(requestId: number, viewer: Viewer) {
  const db = getDb();
  const { row: r, access } = assertAccess(requestId, viewer);
  const categoryRow = db.get('SELECT * FROM service_categories WHERE code = ?', [r.category_code]);
  const category = mapCategory(categoryRow!);

  const pending = db.get(
    `SELECT o.*, org.name AS org_name, u.call_sign, f.name AS facility_name FROM request_offers o
       JOIN provider_organizations org ON org.id = o.org_id
       LEFT JOIN emergency_units u ON u.id = o.unit_id LEFT JOIN facilities f ON f.id = o.facility_id
      WHERE o.request_id = ? AND o.status = 'PENDING'`,
    [requestId],
  );

  const a = db.get(
    `SELECT a.*, org.name AS org_name, org.phone AS org_phone, org.is_demo,
            u.call_sign, u.unit_type, u.capabilities_json AS unit_caps, u.lat AS unit_lat, u.lng AS unit_lng, u.location_source, u.location_updated_at,
            f.name AS f_name, f.address AS f_address, f.phone AS f_phone, f.lat AS f_lat, f.lng AS f_lng,
            d.name AS d_name, d.address AS d_address, d.phone AS d_phone, d.lat AS d_lat, d.lng AS d_lng, d.specialties_json AS d_specialties,
            d.resources_json AS d_resources, d.resources_updated_at AS d_resources_updated_at
       FROM service_assignments a JOIN provider_organizations org ON org.id = a.org_id
       LEFT JOIN emergency_units u ON u.id = a.unit_id
       LEFT JOIN facilities f ON f.id = a.facility_id
       LEFT JOIN facilities d ON d.id = a.destination_facility_id
      WHERE a.request_id = ?`,
    [requestId],
  );

  const latestRoute = (purpose: string) =>
    db.get('SELECT * FROM route_calculations WHERE request_id = ? AND purpose = ? ORDER BY id DESC LIMIT 1', [requestId, purpose]);

  let destination = null;
  if (a?.destination_facility_id) {
    const plan = latestRoute('INCIDENT_TO_HOSPITAL_PLAN');
    destination = {
      id: a.destination_facility_id,
      name: a.d_name,
      address: a.d_address,
      phone: a.d_phone,
      lat: a.d_lat,
      lng: a.d_lng,
      specialties: parseJson<string[]>(a.d_specialties, []),
      resources: parseJson(a.d_resources, []),
      resourcesUpdatedAt: a.d_resources_updated_at,
      reason: a.destination_reason,
      etaSeconds: plan ? Math.round(plan.duration_s) : null,
      distanceM: plan ? Math.round(plan.distance_m) : null,
      geometry: plan ? parseJson(plan.geometry_json, []) : [],
    };
  }

  let facilityRoute = null;
  if (a?.facility_id) {
    const fr = latestRoute('USER_TO_FACILITY');
    if (fr) facilityRoute = { etaSeconds: Math.round(fr.duration_s), distanceM: Math.round(fr.distance_m), geometry: parseJson(fr.geometry_json, []) };
  }

  // Live tracking state; after a restart fall back to the last persisted route + location.
  let tracking = a?.status === 'ACTIVE' ? getTrackingSnapshot(requestId) : null;
  if (!tracking && a?.unit_id && a.status === 'ACTIVE') {
    const lr = db.get(`SELECT * FROM route_calculations WHERE request_id = ? AND purpose IN ('UNIT_TO_INCIDENT','INCIDENT_TO_DESTINATION') ORDER BY id DESC LIMIT 1`, [requestId]);
    if (lr) {
      tracking = {
        requestId, assignmentId: a.id, phase: lr.purpose === 'UNIT_TO_INCIDENT' ? 'TO_INCIDENT' : 'TO_DESTINATION',
        unit: { id: a.unit_id, callSign: a.call_sign, lat: a.unit_lat, lng: a.unit_lng, heading: null, source: a.location_source, updatedAt: a.location_updated_at },
        etaSeconds: Math.round(lr.duration_s ?? 0), remainingDistanceM: Math.round(lr.distance_m ?? 0), routeGeometry: parseJson(lr.geometry_json, []),
        routeCalculationId: lr.id, trafficSnapshotId: lr.traffic_snapshot_id, trigger: 'RESTORED', simulated: a.location_source === 'SIMULATED',
        simulationRunning: false, updatedAt: lr.created_at,
      };
    }
  }

  const showContact = access !== null;
  return {
    id: r.id,
    publicCode: r.public_code,
    status: r.status as RequestStatus,
    access,
    category: { code: category.code, name: category.name, color: category.color, icon: category.icon, dispatchMode: category.dispatchMode, needsDestination: category.needsDestination },
    description: r.description,
    requiredCapabilities: parseJson<string[]>(r.required_capabilities_json, []),
    specialty: r.required_specialty,
    location: { lat: r.lat, lng: r.lng, address: r.address },
    isGuest: !r.user_id,
    requester: access === 'OWNER' ? null : { name: r.guest_name ?? db.get('SELECT name FROM users WHERE id = ?', [r.user_id])?.name ?? 'User', phone: showContact && ACTIVE_ASSIGNED.includes(r.status) ? r.contact_phone : null },
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    acceptedAt: r.accepted_at,
    closedAt: r.closed_at,
    cancelReason: r.cancel_reason,
    pendingOffer: pending
      ? { offerId: pending.id, orgName: pending.org_name, unitCallSign: pending.call_sign, facilityName: pending.facility_name, rank: pending.rank, expiresAt: pending.expires_at, etaSeconds: Math.round(pending.eta_seconds ?? 0) }
      : null,
    assignment: a
      ? {
          id: a.id,
          status: a.status,
          org: { id: a.org_id, name: a.org_name, phone: a.org_phone, isDemo: !!a.is_demo },
          unit: a.unit_id ? { id: a.unit_id, callSign: a.call_sign, unitType: a.unit_type, capabilities: parseJson<string[]>(a.unit_caps, []), lat: a.unit_lat, lng: a.unit_lng, locationSource: a.location_source, locationUpdatedAt: a.location_updated_at } : null,
          facility: a.facility_id ? { id: a.facility_id, name: a.f_name, address: a.f_address, phone: a.f_phone, lat: a.f_lat, lng: a.f_lng } : null,
          acceptedAt: a.accepted_at,
          arrivedAt: a.arrived_at,
          completedAt: a.completed_at,
        }
      : null,
    destination,
    facilityRoute,
    tracking,
    offers:
      access === 'OWNER'
        ? undefined
        : db.all(`SELECT o.id, o.org_id, o.status, o.rank, o.offered_at, o.responded_at, o.reason, org.name AS org_name FROM request_offers o JOIN provider_organizations org ON org.id = o.org_id WHERE o.request_id = ? ORDER BY o.id`, [requestId])
            .filter((o) => access === 'ADMIN' || o.org_id === viewer.user?.staff?.orgId)
            .map((o) => ({ id: o.id, status: o.status, rank: o.rank, orgName: o.org_name, offeredAt: o.offered_at, respondedAt: o.responded_at, reason: o.reason })),
    timeline: timeline(requestId),
    emergencyNumbers: config.emergencyNumbers,
  };
}

export function broadcastRequest(requestId: number): void {
  const db = getDb();
  const r = db.get('SELECT id, status, user_id, updated_at, category_code, public_code FROM emergency_requests WHERE id = ?', [requestId]);
  if (!r) return;
  const summary = { requestId, publicCode: r.public_code, status: r.status, updatedAt: r.updated_at, category: r.category_code };
  // Room members re-fetch the full view with their own permissions.
  realtime.toRequest(requestId, 'request:updated', summary);
  if (r.user_id) realtime.toUser(r.user_id, 'request:updated', summary);
  const a = db.get('SELECT org_id FROM service_assignments WHERE request_id = ?', [requestId]);
  if (a) realtime.toOrg(a.org_id, 'request:updated', summary);
  realtime.toAdmins('request:updated', summary);
}

export function listUserRequests(userId: number) {
  return getDb()
    .all(
      `SELECT r.id, r.public_code, r.status, r.category_code, c.name AS category_name, c.color, r.description, r.created_at, r.updated_at, r.address, r.lat, r.lng,
              org.name AS org_name
         FROM emergency_requests r JOIN service_categories c ON c.code = r.category_code
         LEFT JOIN service_assignments a ON a.request_id = r.id LEFT JOIN provider_organizations org ON org.id = a.org_id
        WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 100`,
      [userId],
    )
    .map((r) => ({
      id: r.id, publicCode: r.public_code, status: r.status, category: { code: r.category_code, name: r.category_name, color: r.color },
      description: r.description, createdAt: r.created_at, updatedAt: r.updated_at, location: { lat: r.lat, lng: r.lng, address: r.address }, providerName: r.org_name,
    }));
}

/** Recover pending offers after a restart: expire overdue ones, re-arm timers for the rest. */
export function restoreOfferTimers(): void {
  for (const o of getDb().all(`SELECT id, expires_at FROM request_offers WHERE status = 'PENDING'`)) scheduleExpiry(o.id, o.expires_at);
}

export function clearOfferTimers(): void {
  for (const t of offerTimers.values()) clearTimeout(t);
  offerTimers.clear();
}
