import { describe, expect, it } from 'vitest';
import { evaluateCandidates, type Candidate } from '../src/modules/matching/matching';

const incident = { lat: 18.52, lng: 73.85 };

function cand(over: Partial<Candidate> & { key: string }): Candidate {
  return {
    kind: 'UNIT', id: Number(over.key.split(':')[1]), orgId: 1, orgName: 'Org', name: over.key, categoryCode: 'AMBULANCE',
    position: { lat: 18.521, lng: 73.851 }, orgVerified: true, orgAvailability: 'AVAILABLE', status: 'AVAILABLE',
    capabilities: ['BLS'], specialties: [], resources: [], coverage: [], phone: '1', address: 'x', updatedAt: '2026-01-01', isDemo: true,
    ...over,
  };
}

/** Fake router: ETA/distance looked up by candidate key. */
const routes = (table: Record<string, [number, number] | null>) => (c: Candidate) => {
  const r = table[c.key];
  return r ? { found: true, durationS: r[0], distanceM: r[1] } : { found: false, durationS: Infinity, distanceM: 0 };
};

describe('provider matching', () => {
  it('recommends the available provider with the lowest road travel time', () => {
    const res = evaluateCandidates([cand({ key: 'unit:1' }), cand({ key: 'unit:2' })], { capabilities: [] }, incident, routes({ 'unit:1': [300, 2000], 'unit:2': [200, 2500] }));
    expect(res.ranked.map((r) => r.candidate.key)).toEqual(['unit:2', 'unit:1']);
    expect(res.ranked[0].recommended).toBe(true);
    expect(res.ranked[0].reason).toMatch(/lowest estimated road travel time/);
  });

  it('skips a geographically nearest provider that is unavailable', () => {
    const nearest = cand({ key: 'unit:1', position: { lat: 18.5201, lng: 73.8501 }, status: 'DISPATCHED' });
    const far = cand({ key: 'unit:2', position: { lat: 18.53, lng: 73.86 } });
    const res = evaluateCandidates([nearest, far], { capabilities: [] }, incident, routes({ 'unit:1': [30, 100], 'unit:2': [400, 3000] }));
    expect(res.ranked.map((r) => r.candidate.key)).toEqual(['unit:2']);
    expect(res.excluded[0].reasons[0]).toMatch(/dispatched/i);
    expect(res.ranked[0].reason).toMatch(/closer in a straight line but was not eligible/);
  });

  it('excludes providers without the required capabilities', () => {
    const res = evaluateCandidates(
      [cand({ key: 'unit:1', capabilities: ['BLS'] }), cand({ key: 'unit:2', capabilities: ['BLS', 'ALS'] })],
      { capabilities: ['ALS'] }, incident, routes({ 'unit:1': [10, 10], 'unit:2': [500, 4000] }),
    );
    expect(res.ranked.map((r) => r.candidate.key)).toEqual(['unit:2']);
    expect(res.excluded[0].reasons[0]).toMatch(/Missing required capability: ALS/);
  });

  it('excludes providers whose service area does not cover the incident', () => {
    const res = evaluateCandidates(
      [cand({ key: 'unit:1', coverage: [{ lat: 18.6, lng: 73.95, radiusKm: 2 }] }), cand({ key: 'unit:2', coverage: [{ lat: 18.52, lng: 73.85, radiusKm: 5 }] })],
      { capabilities: [] }, incident, routes({ 'unit:1': [10, 10], 'unit:2': [100, 100] }),
    );
    expect(res.ranked.map((r) => r.candidate.key)).toEqual(['unit:2']);
    expect(res.excluded[0].reasons[0]).toMatch(/outside the provider/);
  });

  it('ranks two providers by estimated arrival time, not straight-line distance', () => {
    const closeButSlow = cand({ key: 'unit:1', position: { lat: 18.5205, lng: 73.8505 } });
    const farButFast = cand({ key: 'unit:2', position: { lat: 18.53, lng: 73.87 } });
    const res = evaluateCandidates([closeButSlow, farButFast], { capabilities: [] }, incident, routes({ 'unit:1': [900, 6000], 'unit:2': [420, 3500] }));
    expect(res.ranked[0].candidate.key).toBe('unit:2');
    expect(res.ranked[0].straightLineM).toBeGreaterThan(res.ranked[1].straightLineM);
    expect(res.ranked[0].reason).toMatch(/road route is slower/);
  });

  it('excludes a hospital whose required resource is reported unavailable', () => {
    const h1 = cand({ key: 'facility:1', kind: 'FACILITY', status: 'OPEN', hasEmergencyDept: true, specialties: ['EMERGENCY', 'CARDIOLOGY'], resources: [{ code: 'ICU_BED', label: 'ICU beds', status: 'UNAVAILABLE' }] });
    const h2 = cand({ key: 'facility:2', kind: 'FACILITY', status: 'OPEN', hasEmergencyDept: true, specialties: ['EMERGENCY', 'CARDIOLOGY'], resources: [{ code: 'ICU_BED', label: 'ICU beds', status: 'LIMITED' }] });
    const h3 = cand({ key: 'facility:3', kind: 'FACILITY', status: 'OPEN', hasEmergencyDept: true, specialties: ['EMERGENCY'] });
    const res = evaluateCandidates([h1, h2, h3], { capabilities: [], specialty: 'CARDIOLOGY', resource: 'ICU_BED', requireEmergencyDept: true }, incident,
      routes({ 'facility:1': [60, 500], 'facility:2': [300, 2000], 'facility:3': [30, 200] }));
    expect(res.ranked.map((r) => r.candidate.key)).toEqual(['facility:2']);
    expect(res.excluded.find((e) => e.candidate.key === 'facility:1')!.reasons[0]).toMatch(/reported unavailable/);
    expect(res.excluded.find((e) => e.candidate.key === 'facility:3')!.reasons.join()).toMatch(/CARDIOLOGY/);
  });

  it('returns an empty ranking with an explanation when no provider is eligible', () => {
    const res = evaluateCandidates([cand({ key: 'unit:1', orgAvailability: 'OFFLINE' })], { capabilities: [] }, incident, routes({ 'unit:1': [1, 1] }));
    expect(res.ranked).toEqual([]);
    expect(res.explanation).toMatch(/No eligible provider/);
    expect(evaluateCandidates([], { capabilities: [] }, incident, routes({})).explanation).toMatch(/No registered provider/);
  });

  it('drops candidates with no drivable route and never trusts unverified organisations', () => {
    const res = evaluateCandidates([cand({ key: 'unit:1' }), cand({ key: 'unit:2', orgVerified: false })], { capabilities: [] }, incident, routes({ 'unit:1': null, 'unit:2': [5, 5] }));
    expect(res.ranked).toEqual([]);
    expect(res.excluded.map((e) => e.reasons[0])).toEqual(['No drivable road route found', 'Organisation is not verified']);
  });

  it('applies transparent tie-breaking: equal ETA → shorter distance → more capabilities → key', () => {
    const res = evaluateCandidates(
      [cand({ key: 'unit:3' }), cand({ key: 'unit:2' }), cand({ key: 'unit:1', capabilities: ['BLS', 'ALS'] }), cand({ key: 'unit:4' })],
      { capabilities: ['BLS'] }, incident,
      routes({ 'unit:1': [100.4, 900], 'unit:2': [100, 800], 'unit:3': [100.2, 800], 'unit:4': [99.9, 1000] }),
    );
    expect(res.ranked.map((r) => r.candidate.key)).toEqual(['unit:2', 'unit:3', 'unit:1', 'unit:4']);
  });
});
