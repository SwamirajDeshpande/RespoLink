/**
 * DB-backed candidate loading + routing, feeding the pure ranking in matching.ts.
 * Only VERIFIED organisations are ever loaded: verification is enforced here, in the backend query.
 */
import { getDb, parseJson, type Row } from '../../db/database';
import type { LatLng } from '../../algorithms/geo';
import { routingEngine, type RouteResult } from '../../services/routingEngine';
import { AppError, badRequest } from '../../utils/http';
import { evaluateCandidates, type Candidate, type MatchRequirements, type MatchResult } from './matching';

export interface Category {
  id: number;
  code: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  dispatchMode: 'UNIT' | 'FACILITY';
  fulfilledBy: string;
  needsDestination: boolean;
  capabilities: { code: string; label: string }[];
  sortOrder: number;
  active: boolean;
}

export function mapCategory(r: Row): Category {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    icon: r.icon,
    color: r.color,
    dispatchMode: r.dispatch_mode,
    fulfilledBy: r.fulfilled_by,
    needsDestination: !!r.needs_destination,
    capabilities: parseJson(r.capabilities_json, []),
    sortOrder: r.sort_order,
    active: !!r.active,
  };
}

export function getCategory(code: string): Category {
  const row = getDb().get('SELECT * FROM service_categories WHERE code = ?', [code]);
  if (!row || !row.active) throw badRequest(`Unknown or inactive service category "${code}"`);
  return mapCategory(row);
}

function coverageByOrg(): Map<number, { lat: number; lng: number; radiusKm: number }[]> {
  const map = new Map<number, { lat: number; lng: number; radiusKm: number }[]>();
  for (const a of getDb().all('SELECT org_id, center_lat, center_lng, radius_km FROM service_areas')) {
    (map.get(a.org_id) ?? map.set(a.org_id, []).get(a.org_id)!).push({ lat: a.center_lat, lng: a.center_lng, radiusKm: a.radius_km });
  }
  return map;
}

export function loadUnitCandidates(categoryCode: string): Candidate[] {
  const coverage = coverageByOrg();
  const rows = getDb().all(
    `SELECT u.*, o.name AS org_name, o.verification_status, o.availability_status, o.phone AS org_phone, o.address AS org_address, o.is_demo,
            EXISTS (SELECT 1 FROM service_assignments a WHERE a.unit_id = u.id AND a.status = 'ACTIVE') AS busy
       FROM emergency_units u JOIN provider_organizations o ON o.id = u.org_id
      WHERE u.category_code = ? AND o.verification_status = 'VERIFIED'`,
    [categoryCode],
  );
  return rows.map((u) => ({
    key: `unit:${u.id}`,
    kind: 'UNIT' as const,
    id: u.id,
    orgId: u.org_id,
    orgName: u.org_name,
    name: `${u.call_sign} · ${u.org_name}`,
    categoryCode: u.category_code,
    position: { lat: u.lat, lng: u.lng },
    orgVerified: u.verification_status === 'VERIFIED',
    orgAvailability: u.availability_status,
    status: u.status,
    capabilities: parseJson<string[]>(u.capabilities_json, []),
    specialties: [],
    resources: [],
    coverage: coverage.get(u.org_id) ?? [],
    phone: u.org_phone,
    address: u.org_address,
    updatedAt: u.location_updated_at > u.updated_at ? u.location_updated_at : u.updated_at,
    isDemo: !!u.is_demo,
    busyWithAssignment: !!u.busy,
  }));
}

export function loadFacilityCandidates(categoryCode: string): Candidate[] {
  const coverage = coverageByOrg();
  const rows = getDb().all(
    `SELECT f.*, o.name AS org_name, o.verification_status, o.availability_status, o.is_demo
       FROM facilities f JOIN provider_organizations o ON o.id = f.org_id
      WHERE o.verification_status = 'VERIFIED'
        AND EXISTS (SELECT 1 FROM provider_services ps JOIN service_categories c ON c.id = ps.category_id
                     WHERE ps.org_id = o.id AND c.code = ?)`,
    [categoryCode],
  );
  return rows.map((f) => ({
    key: `facility:${f.id}`,
    kind: 'FACILITY' as const,
    id: f.id,
    orgId: f.org_id,
    orgName: f.org_name,
    name: f.name,
    categoryCode,
    position: { lat: f.lat, lng: f.lng },
    orgVerified: f.verification_status === 'VERIFIED',
    orgAvailability: f.availability_status,
    status: f.status,
    capabilities: [],
    specialties: parseJson<string[]>(f.specialties_json, []),
    resources: parseJson(f.resources_json, []),
    coverage: coverage.get(f.org_id) ?? [],
    phone: f.phone,
    address: f.address,
    updatedAt: f.resources_updated_at ?? f.updated_at,
    isDemo: !!f.is_demo,
    hasEmergencyDept: !!f.has_emergency_dept,
  }));
}

export function assertInsideNetwork(p: LatLng): void {
  if (!routingEngine.isInsideNetwork(p)) {
    throw new AppError(
      422,
      'OUTSIDE_COVERAGE',
      'This location is outside the road network loaded for this deployment. Call the emergency number directly or choose a location inside the service area.',
    );
  }
}

export interface MatchInput {
  categoryCode: string;
  location: LatLng;
  capabilities: string[];
  specialty?: string | null;
  resource?: string | null;
}

/** Find, filter, route and rank providers for one category at one location. */
export function matchProviders(input: MatchInput): MatchResult<RouteResult> & { category: Category } {
  const category = getCategory(input.categoryCode);
  assertInsideNetwork(input.location);
  const req: MatchRequirements = {
    capabilities: input.capabilities,
    specialty: input.specialty ?? null,
    resource: input.resource ?? null,
    requireEmergencyDept: category.fulfilledBy === 'HOSPITAL' && category.dispatchMode === 'FACILITY',
  };
  if (category.dispatchMode === 'UNIT') {
    // A vehicle drives from its current position to the incident.
    const result = evaluateCandidates(loadUnitCandidates(category.fulfilledBy), req, input.location, (c) => routingEngine.route(c.position, input.location));
    return { ...result, category };
  }
  // The person travels from their location to the facility.
  const result = evaluateCandidates(loadFacilityCandidates(category.fulfilledBy), req, input.location, (c) => routingEngine.route(input.location, c.position));
  return { ...result, category };
}

/**
 * Second leg of an ambulance response: rank hospitals from the incident.
 * Uses provider-declared specialties/resources only (never invented capacity).
 */
export function rankDestinationHospitals(incident: LatLng, specialty?: string | null): MatchResult<RouteResult> {
  return evaluateCandidates(
    loadFacilityCandidates('HOSPITAL'),
    { capabilities: [], specialty: specialty ?? null, requireEmergencyDept: true },
    incident,
    (c) => routingEngine.route(incident, c.position),
  );
}

/** Serialise a ranked result for API responses (route geometry included for map display). */
export function serialiseMatch(result: MatchResult<RouteResult>, includeGeometry = true) {
  return {
    explanation: result.explanation,
    ranked: result.ranked.map((r) => ({
      key: r.candidate.key,
      kind: r.candidate.kind,
      id: r.candidate.id,
      orgId: r.candidate.orgId,
      orgName: r.candidate.orgName,
      name: r.candidate.name,
      position: r.candidate.position,
      phone: r.candidate.phone,
      address: r.candidate.address,
      capabilities: r.candidate.capabilities,
      specialties: r.candidate.specialties,
      resources: r.candidate.resources,
      status: r.candidate.status,
      availability: r.candidate.orgAvailability,
      verified: r.candidate.orgVerified,
      isDemo: r.candidate.isDemo,
      updatedAt: r.candidate.updatedAt,
      rank: r.rank,
      recommended: r.recommended,
      reason: r.reason,
      straightLineM: Math.round(r.straightLineM),
      etaSeconds: Math.round(r.route.durationS),
      distanceM: Math.round(r.route.distanceM),
      via: r.route.via,
      trafficSnapshotId: r.route.trafficSnapshotId,
      computeMs: Math.round(r.route.computeMs * 100) / 100,
      geometry: includeGeometry ? r.route.geometry : undefined,
    })),
    excluded: result.excluded.map((e) => ({
      key: e.candidate.key,
      name: e.candidate.name,
      orgName: e.candidate.orgName,
      position: e.candidate.position,
      phone: e.candidate.phone,
      status: e.candidate.status,
      availability: e.candidate.orgAvailability,
      straightLineM: Math.round(e.straightLineM),
      reasons: e.reasons,
      updatedAt: e.candidate.updatedAt,
      isDemo: e.candidate.isDemo,
    })),
  };
}
