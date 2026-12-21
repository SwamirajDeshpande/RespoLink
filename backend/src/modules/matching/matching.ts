/**
 * Provider matching & ranking (pure functions, no DB / Express).
 *
 * Policy
 *  1. FILTER: drop candidates that are not verified, not available, lack the
 *     required capabilities / specialty / resource, or do not cover the incident.
 *  2. ROUTE:  compute the real road route (Dijkstra, travel-time metric) for
 *     every remaining candidate. Unreachable candidates are dropped.
 *  3. RANK:   ascending estimated travel time. Tie-break (|Δt| < 1 s):
 *     shorter road distance, then more matching capabilities, then stable key.
 *
 * The geographically closest candidate is never chosen just for being closest;
 * when it is not the recommendation we explain why.
 */
import { haversineM, type LatLng } from '../../algorithms/geo';

export type CandidateKind = 'UNIT' | 'FACILITY';
export type ResourceStatus = 'AVAILABLE' | 'LIMITED' | 'UNAVAILABLE' | 'UNKNOWN';

export interface Resource {
  code: string;
  label: string;
  status: ResourceStatus;
}

export interface CoverageArea {
  lat: number;
  lng: number;
  radiusKm: number;
}

export interface Candidate {
  key: string; // "unit:12" | "facility:4"
  kind: CandidateKind;
  id: number;
  orgId: number;
  orgName: string;
  name: string;
  categoryCode: string;
  position: LatLng;
  orgVerified: boolean;
  orgAvailability: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE' | 'OFFLINE';
  /** Unit status (AVAILABLE/DISPATCHED/...) or facility status (OPEN/DIVERTING/CLOSED). */
  status: string;
  capabilities: string[];
  specialties: string[];
  resources: Resource[];
  coverage: CoverageArea[];
  phone: string;
  address: string;
  updatedAt: string;
  isDemo: boolean;
  hasEmergencyDept?: boolean;
  /** Set when the unit already holds an active assignment. */
  busyWithAssignment?: boolean;
}

export interface MatchRequirements {
  capabilities: string[];
  specialty?: string | null;
  resource?: string | null;
  /** FACILITY destinations for patients should have an emergency department. */
  requireEmergencyDept?: boolean;
}

export interface RouteEstimate {
  found: boolean;
  durationS: number;
  distanceM: number;
}

export interface RankedCandidate<R extends RouteEstimate = RouteEstimate> {
  candidate: Candidate;
  route: R;
  straightLineM: number;
  rank: number;
  matchedCapabilities: string[];
  recommended: boolean;
  reason: string;
}

export interface ExcludedCandidate {
  candidate: Candidate;
  straightLineM: number;
  reasons: string[];
}

export interface MatchResult<R extends RouteEstimate = RouteEstimate> {
  ranked: RankedCandidate<R>[];
  excluded: ExcludedCandidate[];
  explanation: string;
}

const AVAILABLE_UNIT = 'AVAILABLE';
const OPEN_FACILITY = 'OPEN';

export function eligibilityReasons(c: Candidate, req: MatchRequirements, incident: LatLng): string[] {
  const reasons: string[] = [];
  if (!c.orgVerified) reasons.push('Organisation is not verified');
  if (c.orgAvailability !== 'AVAILABLE') reasons.push(`Organisation is ${c.orgAvailability.toLowerCase()}`);
  if (c.kind === 'UNIT') {
    if (c.status !== AVAILABLE_UNIT) reasons.push(`Unit is ${c.status.toLowerCase()}`);
    if (c.busyWithAssignment) reasons.push('Unit is already assigned to another emergency');
  } else if (c.status !== OPEN_FACILITY) {
    reasons.push(`Facility is ${c.status.toLowerCase()}`);
  }
  const offered = new Set([...c.capabilities, ...c.specialties]);
  const missing = req.capabilities.filter((cap) => !offered.has(cap));
  if (missing.length) reasons.push(`Missing required capability: ${missing.join(', ')}`);
  if (req.specialty && !c.specialties.includes(req.specialty)) reasons.push(`No ${req.specialty} department listed`);
  if (req.requireEmergencyDept && c.kind === 'FACILITY' && !c.hasEmergencyDept) reasons.push('No emergency department listed');
  if (req.resource) {
    const r = c.resources.find((x) => x.code === req.resource);
    if (!r) reasons.push(`Does not list resource ${req.resource}`);
    else if (r.status === 'UNAVAILABLE') reasons.push(`${r.label} reported unavailable`);
  }
  if (c.coverage.length && !c.coverage.some((a) => haversineM(incident, a) <= a.radiusKm * 1000)) {
    reasons.push('Location is outside the provider’s service area');
  }
  return reasons;
}

function fmtMin(s: number): string {
  const m = s / 60;
  return m < 1 ? '<1 min' : `${Math.round(m)} min`;
}
function fmtKm(m: number): string {
  return `${(m / 1000).toFixed(1)} km`;
}

export function compareRanked(a: { route: RouteEstimate; matchedCapabilities: string[]; candidate: Candidate }, b: typeof a): number {
  const dt = a.route.durationS - b.route.durationS;
  if (Math.abs(dt) >= 1) return dt;
  const dd = a.route.distanceM - b.route.distanceM;
  if (Math.abs(dd) >= 1) return dd;
  const dc = b.matchedCapabilities.length - a.matchedCapabilities.length;
  if (dc !== 0) return dc;
  return a.candidate.key < b.candidate.key ? -1 : a.candidate.key > b.candidate.key ? 1 : 0;
}

/**
 * Filter → route → rank.
 * `routeFn` computes the road route for one candidate (direction depends on the caller:
 * unit → incident for dispatch, incident → facility for destinations).
 */
export function evaluateCandidates<R extends RouteEstimate>(
  candidates: Candidate[],
  req: MatchRequirements,
  incident: LatLng,
  routeFn: (c: Candidate) => R,
): MatchResult<R> {
  const excluded: ExcludedCandidate[] = [];
  const routed: Omit<RankedCandidate<R>, 'rank' | 'recommended' | 'reason'>[] = [];

  for (const c of candidates) {
    const straightLineM = haversineM(c.position, incident);
    const reasons = eligibilityReasons(c, req, incident);
    if (reasons.length) {
      excluded.push({ candidate: c, straightLineM, reasons });
      continue;
    }
    const route = routeFn(c);
    if (!route.found || !Number.isFinite(route.durationS)) {
      excluded.push({ candidate: c, straightLineM, reasons: ['No drivable road route found'] });
      continue;
    }
    const offered = new Set([...c.capabilities, ...c.specialties]);
    routed.push({ candidate: c, route, straightLineM, matchedCapabilities: req.capabilities.filter((x) => offered.has(x)) });
  }

  routed.sort(compareRanked);
  const ranked: RankedCandidate<R>[] = routed.map((r, i) => ({ ...r, rank: i + 1, recommended: i === 0, reason: '' }));

  if (ranked.length) {
    const top = ranked[0];
    const caps = req.capabilities.length ? `supports ${req.capabilities.join(', ')}` : 'supports the requested service';
    let reason = `Recommended because it is available, ${caps} and has the lowest estimated road travel time (${fmtMin(top.route.durationS)}, ${fmtKm(top.route.distanceM)}).`;

    // Explain when the straight-line-closest option was not chosen.
    const all = [...ranked.map((r) => ({ c: r.candidate, d: r.straightLineM })), ...excluded.map((e) => ({ c: e.candidate, d: e.straightLineM }))];
    const nearest = all.sort((a, b) => a.d - b.d)[0];
    if (nearest && nearest.c.key !== top.candidate.key) {
      const nearestRanked = ranked.find((r) => r.candidate.key === nearest.c.key);
      const nearestExcluded = excluded.find((e) => e.candidate.key === nearest.c.key);
      if (nearestRanked) {
        reason += ` ${nearest.c.name} is closer in a straight line but its road route is slower (${fmtMin(nearestRanked.route.durationS)}).`;
      } else if (nearestExcluded) {
        reason += ` ${nearest.c.name} is closer in a straight line but was not eligible: ${nearestExcluded.reasons[0].toLowerCase()}.`;
      }
    }
    top.reason = reason;
    for (const r of ranked.slice(1)) {
      r.reason = `Estimated ${fmtMin(r.route.durationS - top.route.durationS)} slower than the recommended option.`;
    }
  }

  const explanation = ranked.length
    ? `${ranked.length} eligible option(s) ranked by estimated road travel time; ${excluded.length} filtered out.`
    : candidates.length
      ? 'No eligible provider is available right now for these requirements.'
      : 'No registered provider offers this service in this area yet.';

  return { ranked, excluded, explanation };
}
