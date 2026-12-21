/**
 * Live tracking of responding units.
 *
 *  - Location updates come from a provider device (browser GPS, with consent)
 *    or from the server-side simulator (demo mode, clearly labelled).
 *  - Each update is persisted (vehicle_locations), projected onto the current
 *    Dijkstra route to compute remaining distance and ETA, and pushed to the
 *    request room.
 *  - The route is recalculated with Dijkstra when the vehicle deviates from it
 *    or a new traffic snapshot is activated.
 */
import { config } from '../../config';
import { getDb, nowIso } from '../../db/database';
import { haversineM, type LatLng } from '../../algorithms/geo';
import { routingEngine, type RouteResult } from '../../services/routingEngine';
import { domainEvents } from '../../services/events';
import { realtime } from '../../sockets/realtime';
import { badRequest, conflict, notFound } from '../../utils/http';

export type Phase = 'TO_INCIDENT' | 'TO_DESTINATION';
export type LocationSource = 'GPS' | 'SIMULATED' | 'MANUAL';

interface Session {
  assignmentId: number;
  requestId: number;
  unitId: number;
  orgId: number;
  callSign: string;
  phase: Phase;
  target: LatLng;
  route: RouteResult;
  routeCalcId: number;
  lastIndex: number;
  arrivedNotified: boolean;
  lastPayload: TrackingPayload | null;
  sim: { timer: NodeJS.Timeout; elapsedS: number; speedup: number } | null;
}

export interface TrackingPayload {
  requestId: number;
  assignmentId: number;
  phase: Phase;
  unit: { id: number; callSign: string; lat: number; lng: number; heading: number | null; source: string; updatedAt: string };
  etaSeconds: number;
  remainingDistanceM: number;
  routeGeometry: [number, number][];
  routeCalculationId: number;
  trafficSnapshotId: number | null;
  trigger: string;
  simulated: boolean;
  simulationRunning: boolean;
  updatedAt: string;
}

const sessions = new Map<number, Session>(); // keyed by unit id

export function recordRoute(
  requestId: number | null,
  purpose: string,
  from: LatLng,
  to: LatLng,
  route: RouteResult,
  trigger: string,
): number {
  return getDb().run(
    `INSERT INTO route_calculations (request_id, purpose, metric, from_lat, from_lng, to_lat, to_lng, from_node, to_node, found,
       distance_m, duration_s, node_count, settled_count, compute_ms, geometry_json, traffic_snapshot_id, trigger)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      requestId, purpose, route.metric, from.lat, from.lng, to.lat, to.lng, route.fromNode, route.toNode, route.found ? 1 : 0,
      route.distanceM, route.durationS, route.nodeCount, route.settledCount, route.computeMs,
      route.found ? JSON.stringify(route.geometry) : null, route.trafficSnapshotId, trigger,
    ],
  ).lastInsertRowid;
}

function loadContext(assignmentId: number) {
  const row = getDb().get(
    `SELECT a.id AS assignment_id, a.request_id, a.unit_id, a.org_id, a.destination_facility_id, a.status AS assignment_status,
            r.status AS request_status, r.lat AS incident_lat, r.lng AS incident_lng,
            u.call_sign, u.lat AS unit_lat, u.lng AS unit_lng,
            f.lat AS dest_lat, f.lng AS dest_lng
       FROM service_assignments a
       JOIN emergency_requests r ON r.id = a.request_id
       LEFT JOIN emergency_units u ON u.id = a.unit_id
       LEFT JOIN facilities f ON f.id = a.destination_facility_id
      WHERE a.id = ?`,
    [assignmentId],
  );
  if (!row) throw notFound('Assignment');
  return row;
}

/** Begin (or refresh) tracking for an accepted assignment that has a moving unit. */
export function startTracking(assignmentId: number, trigger = 'ACCEPTED'): TrackingPayload | null {
  const ctx = loadContext(assignmentId);
  if (!ctx.unit_id || ctx.assignment_status !== 'ACTIVE') return null;
  const phase: Phase = ctx.request_status === 'TRANSPORTING' ? 'TO_DESTINATION' : 'TO_INCIDENT';
  const target = phase === 'TO_DESTINATION' && ctx.dest_lat != null ? { lat: ctx.dest_lat, lng: ctx.dest_lng } : { lat: ctx.incident_lat, lng: ctx.incident_lng };
  const from = { lat: ctx.unit_lat, lng: ctx.unit_lng };
  const route = routingEngine.route(from, target);
  const routeCalcId = recordRoute(ctx.request_id, phase === 'TO_INCIDENT' ? 'UNIT_TO_INCIDENT' : 'INCIDENT_TO_DESTINATION', from, target, route, trigger);

  const existing = sessions.get(ctx.unit_id);
  if (existing?.sim) clearInterval(existing.sim.timer);
  const session: Session = {
    assignmentId,
    requestId: ctx.request_id,
    unitId: ctx.unit_id,
    orgId: ctx.org_id,
    callSign: ctx.call_sign,
    phase,
    target,
    route,
    routeCalcId,
    lastIndex: 0,
    arrivedNotified: false,
    lastPayload: null,
    sim: null,
  };
  sessions.set(ctx.unit_id, session);
  const unit = getDb().get('SELECT location_source, location_updated_at FROM emergency_units WHERE id = ?', [ctx.unit_id]);
  const payload = buildPayload(session, from, null, unit?.location_source ?? 'BASE', trigger);
  publish(session, payload);
  // Re-routing within the same phase (deviation, traffic change) keeps a running simulation going. A phase change
  // (incident -> hospital leg) deliberately does not: the crew starts the next leg explicitly.
  if (existing?.sim && existing.phase === phase) startSimulation(ctx.unit_id, existing.sim.speedup);
  return payload;
}

export function stopTracking(unitId: number): void {
  const s = sessions.get(unitId);
  if (s?.sim) clearInterval(s.sim.timer);
  sessions.delete(unitId);
}

function remainingFrom(session: Session, pos: LatLng): { alongM: number; index: number; offRouteM: number } {
  const g = session.route.geometry;
  if (g.length < 2) return { alongM: 0, index: 0, offRouteM: haversineM(pos, session.target) };
  // Search forward from the last known segment so routes that double back don't make the marker jump.
  let best = { index: session.lastIndex, t: 0, d: Infinity };
  const start = Math.max(0, session.lastIndex - 2);
  for (let i = start; i < g.length - 1; i++) {
    const a = { lat: g[i][0], lng: g[i][1] };
    const b = { lat: g[i + 1][0], lng: g[i + 1][1] };
    const kx = Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
    const dx = (b.lng - a.lng) * kx, dy = b.lat - a.lat;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : (((pos.lng - a.lng) * kx) * dx + (pos.lat - a.lat) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const p = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
    const d = haversineM(pos, p);
    if (d < best.d - 0.01) best = { index: i, t, d };
  }
  const cum = session.route.cumDistanceM;
  const alongM = cum[best.index] + (cum[best.index + 1] - cum[best.index]) * best.t;
  return { alongM, index: best.index, offRouteM: best.d };
}

function buildPayload(session: Session, pos: LatLng, heading: number | null, source: string, trigger: string): TrackingPayload {
  const r = session.route;
  let etaSeconds = 0;
  let remainingDistanceM = haversineM(pos, session.target);
  let routeGeometry: [number, number][] = [[pos.lat, pos.lng], [session.target.lat, session.target.lng]];
  if (r.found && r.geometry.length >= 2) {
    const { alongM, index } = remainingFrom(session, pos);
    session.lastIndex = index;
    const cumD = r.cumDistanceM;
    const cumT = r.cumTimeS;
    const segD = cumD[index + 1] - cumD[index];
    const frac = segD > 0 ? (alongM - cumD[index]) / segD : 0;
    const elapsedT = cumT[index] + (cumT[index + 1] - cumT[index]) * frac;
    etaSeconds = Math.max(0, r.durationS - elapsedT);
    remainingDistanceM = Math.max(0, r.distanceM - alongM);
    routeGeometry = [[pos.lat, pos.lng], ...r.geometry.slice(index + 1)];
  }
  const payload: TrackingPayload = {
    requestId: session.requestId,
    assignmentId: session.assignmentId,
    phase: session.phase,
    unit: { id: session.unitId, callSign: session.callSign, lat: pos.lat, lng: pos.lng, heading, source, updatedAt: nowIso() },
    etaSeconds: Math.round(etaSeconds),
    remainingDistanceM: Math.round(remainingDistanceM),
    routeGeometry,
    routeCalculationId: session.routeCalcId,
    trafficSnapshotId: r.trafficSnapshotId,
    trigger,
    simulated: source === 'SIMULATED',
    simulationRunning: !!session.sim,
    updatedAt: nowIso(),
  };
  session.lastPayload = payload;
  return payload;
}

function publish(session: Session, payload: TrackingPayload): void {
  realtime.toRequest(session.requestId, 'tracking:update', payload);
  realtime.toOrg(session.orgId, 'tracking:update', payload);
}

/**
 * Ingest one location fix for a unit (from GPS, simulator or manual placement).
 * Returns the tracking payload when the unit is on an active assignment.
 */
export function handleLocation(
  unitId: number,
  pos: LatLng,
  source: LocationSource,
  extra: { heading?: number | null; speedMps?: number | null; accuracyM?: number | null } = {},
): TrackingPayload | null {
  const db = getDb();
  const unit = db.get('SELECT id, org_id, call_sign FROM emergency_units WHERE id = ?', [unitId]);
  if (!unit) throw notFound('Unit');
  const session = sessions.get(unitId);
  const ts = nowIso();
  db.run('UPDATE emergency_units SET lat = ?, lng = ?, location_source = ?, location_updated_at = ?, updated_at = ? WHERE id = ?', [
    pos.lat, pos.lng, source, ts, ts, unitId,
  ]);
  db.run('INSERT INTO vehicle_locations (unit_id, request_id, lat, lng, heading, speed_mps, accuracy_m, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    unitId, session?.requestId ?? null, pos.lat, pos.lng, extra.heading ?? null, extra.speedMps ?? null, extra.accuracyM ?? null, source,
  ]);

  const locationEvent = { unitId, lat: pos.lat, lng: pos.lng, source, updatedAt: ts };
  realtime.toOrg(unit.org_id, 'unit:location', locationEvent);
  realtime.toAdmins('unit:location', locationEvent); // live admin overview map
  if (!session) return null;

  domainEvents.emitEvent('unit:moving', { assignmentId: session.assignmentId, requestId: session.requestId, unitId });

  let trigger = 'LOCATION_UPDATE';
  if (session.route.found) {
    const { offRouteM } = remainingFrom(session, pos);
    if (offRouteM > config.dispatch.deviationThresholdM) {
      // Vehicle left the planned path: run Dijkstra again from where it actually is.
      session.route = routingEngine.route(pos, session.target);
      session.routeCalcId = recordRoute(session.requestId, session.phase === 'TO_INCIDENT' ? 'UNIT_TO_INCIDENT' : 'INCIDENT_TO_DESTINATION', pos, session.target, session.route, 'DEVIATION');
      session.lastIndex = 0;
      trigger = 'REROUTED_DEVIATION';
    }
  }
  const payload = buildPayload(session, pos, extra.heading ?? null, source, trigger);
  publish(session, payload);

  const distToTarget = haversineM(pos, session.target);
  if (!session.arrivedNotified && (distToTarget <= config.dispatch.arrivalThresholdM || (payload.remainingDistanceM <= config.dispatch.arrivalThresholdM && session.route.found))) {
    session.arrivedNotified = true;
    domainEvents.emitEvent('unit:arrived', { assignmentId: session.assignmentId, requestId: session.requestId, unitId, phase: session.phase });
  }
  return payload;
}

/** Recalculate every active route (e.g. after a new traffic snapshot). */
export function recalculateAll(trigger: string): void {
  for (const s of sessions.values()) {
    const unit = getDb().get('SELECT lat, lng, location_source FROM emergency_units WHERE id = ?', [s.unitId]);
    if (!unit) continue;
    const from = { lat: unit.lat, lng: unit.lng };
    s.route = routingEngine.route(from, s.target);
    s.routeCalcId = recordRoute(s.requestId, s.phase === 'TO_INCIDENT' ? 'UNIT_TO_INCIDENT' : 'INCIDENT_TO_DESTINATION', from, s.target, s.route, trigger);
    s.lastIndex = 0;
    if (s.sim) s.sim.elapsedS = 0;
    publish(s, buildPayload(s, from, null, unit.location_source, trigger));
  }
}

domainEvents.onEvent('traffic:changed', () => recalculateAll('TRAFFIC_UPDATE'));

/** Position after `t` seconds of driving along the route at the estimated per-edge speeds. */
function positionAtTime(route: RouteResult, t: number): { pos: LatLng; heading: number; done: boolean } {
  const cumT = route.cumTimeS;
  const g = route.geometry;
  if (t >= route.durationS || g.length < 2) {
    const last = g[g.length - 1];
    return { pos: { lat: last[0], lng: last[1] }, heading: 0, done: true };
  }
  let i = 0;
  while (i < cumT.length - 2 && cumT[i + 1] <= t) i++;
  const span = cumT[i + 1] - cumT[i];
  const f = span > 0 ? (t - cumT[i]) / span : 1;
  const a = g[i], b = g[i + 1];
  const heading = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return { pos: { lat: a[0] + (b[0] - a[0]) * f, lng: a[1] + (b[1] - a[1]) * f }, heading: (heading + 360) % 360, done: false };
}

/** Demo mode: move the unit along its Dijkstra route on the server (labelled SIMULATED). */
export function startSimulation(unitId: number, speedup = config.mode.simulationSpeedup): void {
  if (!config.mode.allowVehicleSimulation) throw badRequest('Vehicle simulation is disabled in this deployment (APP_MODE=real)');
  const session = sessions.get(unitId);
  if (!session) throw conflict('This unit has no active assignment to simulate. Accept a request first.');
  if (!session.route.found) throw conflict('No road route is available for this assignment');
  if (session.sim) clearInterval(session.sim.timer);
  const tickMs = config.isTest ? 50 : 1000;
  const sim = { elapsedS: 0, speedup: Math.max(0.5, Math.min(30, speedup)), timer: undefined as unknown as NodeJS.Timeout };
  sim.timer = setInterval(() => {
    const current = sessions.get(unitId);
    if (!current || current.sim !== sim) return clearInterval(sim.timer);
    sim.elapsedS += (tickMs / 1000) * sim.speedup;
    const { pos, heading, done } = positionAtTime(current.route, sim.elapsedS);
    try {
      handleLocation(unitId, pos, 'SIMULATED', { heading });
    } catch {
      clearInterval(sim.timer);
      return;
    }
    if (done) {
      clearInterval(sim.timer);
      if (sessions.get(unitId)?.sim === sim) sessions.get(unitId)!.sim = null;
      const s = sessions.get(unitId);
      if (s?.lastPayload) publish(s, { ...s.lastPayload, simulationRunning: false });
    }
  }, tickMs);
  sim.timer.unref?.();
  session.sim = sim;
}

export function stopSimulation(unitId: number): void {
  const s = sessions.get(unitId);
  if (s?.sim) {
    clearInterval(s.sim.timer);
    s.sim = null;
    if (s.lastPayload) publish(s, { ...s.lastPayload, simulationRunning: false });
  }
}

export function isSimulating(unitId: number): boolean {
  return !!sessions.get(unitId)?.sim;
}

/** Latest tracking state for a request (in-memory session, or rebuilt from the DB after a restart). */
export function getTrackingSnapshot(requestId: number): TrackingPayload | null {
  for (const s of sessions.values()) if (s.requestId === requestId) return s.lastPayload;
  return null;
}

/** Rebuild sessions for active assignments after a server restart. */
export function resumeActiveSessions(): number {
  const rows = getDb().all(`SELECT id FROM service_assignments WHERE status = 'ACTIVE' AND unit_id IS NOT NULL`);
  for (const r of rows) {
    try {
      startTracking(r.id, 'SERVER_RESTART');
    } catch {
      /* ignore broken rows */
    }
  }
  return rows.length;
}

export function stopAllSimulations(): void {
  for (const s of sessions.values()) if (s.sim) clearInterval(s.sim.timer);
  sessions.clear();
}
