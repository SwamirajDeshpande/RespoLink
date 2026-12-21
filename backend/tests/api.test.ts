import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '../src/db/database';
import { clearOfferTimers, expireOffer } from '../src/modules/requests/requestService';
import { getTrackingSnapshot, handleLocation, stopAllSimulations } from '../src/modules/tracking/trackingService';
import { auth, login, pointAt, setupApp, type App } from './helpers';

let app: App;
let userToken: string;
let adminToken: string;
let ambulanceToken: string;

beforeAll(async () => {
  app = await setupApp();
  [userToken, adminToken, ambulanceToken] = await Promise.all([
    login(app, 'user@responlink.demo'),
    login(app, 'admin@responlink.demo'),
    login(app, 'ambulance@responlink.demo'),
  ]);
});

afterAll(() => {
  stopAllSimulations();
  clearOfferTimers();
});

const incident = () => pointAt(0.5, 0.5);

async function createMedicalRequest(token = userToken, extra: Record<string, unknown> = {}) {
  const res = await request(app)
    .post('/api/requests')
    .set(auth(token))
    .send({ categoryCode: 'AMBULANCE', location: incident(), description: 'Elderly person collapsed', capabilities: ['BLS'], ...extra });
  expect(res.status).toBe(201);
  return res.body.data;
}

/** Find which org currently holds the pending offer and log in as its owner. */
async function pendingOfferOwnerToken(requestId: number) {
  const o = getDb().get(
    `SELECT u.email FROM request_offers o JOIN provider_organizations org ON org.id = o.org_id JOIN users u ON u.id = org.owner_user_id WHERE o.request_id = ? AND o.status = 'PENDING'`,
    [requestId],
  );
  return o ? login(app, o.email) : null;
}

describe('authentication', () => {
  it('registers, reads profile, refreshes and logs out', async () => {
    const agent = request.agent(app);
    const reg = await agent.post('/api/auth/register').send({ name: 'Test Person', email: 'new.person@example.com', password: 'Secret123', phone: '+91 98765 43210' });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('USER');
    const me = await agent.get('/api/auth/me').set(auth(reg.body.data.accessToken));
    expect(me.body.data.user.email).toBe('new.person@example.com');
    const refreshed = await agent.post('/api/auth/refresh');
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();
    await agent.post('/api/auth/logout');
    expect((await agent.post('/api/auth/refresh')).status).toBe(401);
  });

  it('supports independent per-tab sessions via body refresh tokens (rotation, reuse rejected)', async () => {
    const a = await request(app).post('/api/auth/login').send({ email: 'user2@responlink.demo', password: 'User@1234' });
    const b = await request(app).post('/api/auth/login').send({ email: 'admin@responlink.demo', password: 'Admin@1234' });
    const tokenA = a.body.data.refreshToken as string;
    expect(tokenA).toBeTruthy();
    const rotated = await request(app).post('/api/auth/refresh').send({ refreshToken: tokenA });
    expect(rotated.status).toBe(200);
    expect(rotated.body.data.user.email).toBe('user2@responlink.demo');
    expect(rotated.body.data.refreshToken).not.toBe(tokenA);
    // The old token was rotated out and cannot be replayed.
    expect((await request(app).post('/api/auth/refresh').send({ refreshToken: tokenA })).status).toBe(401);
    // The other tab's session is unaffected.
    const other = await request(app).post('/api/auth/refresh').send({ refreshToken: b.body.data.refreshToken });
    expect(other.body.data.user.role).toBe('ADMIN');
  });

  it('rejects duplicate emails, weak passwords and wrong credentials', async () => {
    expect((await request(app).post('/api/auth/register').send({ name: 'Dup', email: 'user@responlink.demo', password: 'Secret123' })).status).toBe(409);
    expect((await request(app).post('/api/auth/register').send({ name: 'Weak', email: 'weak@example.com', password: 'short' })).status).toBe(400);
    const bad = await request(app).post('/api/auth/login').send({ email: 'user@responlink.demo', password: 'wrong-password1' });
    expect(bad.status).toBe(401);
    expect(bad.body.success).toBe(false);
  });
});

describe('authorisation', () => {
  it('blocks anonymous and non-admin access to admin APIs', async () => {
    expect((await request(app).get('/api/admin/analytics')).status).toBe(401);
    expect((await request(app).get('/api/admin/analytics').set(auth(userToken))).status).toBe(403);
    expect((await request(app).get('/api/admin/analytics').set(auth(ambulanceToken))).status).toBe(403);
    expect((await request(app).get('/api/admin/analytics').set(auth(adminToken))).status).toBe(200);
  });

  it('blocks normal users from provider APIs', async () => {
    expect((await request(app).get('/api/providers/dashboard').set(auth(userToken))).status).toBe(403);
    expect((await request(app).post('/api/units').set(auth(userToken)).send({})).status).toBe(403);
  });

  it('validates input and returns consistent error JSON', async () => {
    const res = await request(app).get('/api/services/nearby?lat=999&lng=73&category=AMBULANCE');
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, error: { code: 'BAD_REQUEST' } });
    const badCaps = await request(app).get('/api/services/nearby?lat=18.52&lng=73.85&category=MEDICAL&capabilities=A-B');
    expect(badCaps.status).toBe(400);
  });
});

describe('provider registration and admin verification', () => {
  it('keeps new providers hidden until an admin verifies them (enforced by the backend)', async () => {
    const loc = pointAt(0.4, 0.4);
    const reg = await request(app)
      .post('/api/providers/register')
      .send({
        organization: {
          name: 'Test Rapid Ambulance', orgType: 'AMBULANCE', address: 'Test address, Pune', lat: loc.lat, lng: loc.lng, phone: '+91 90000 99999',
          email: 'ops@test-rapid.example', services: [{ categoryCode: 'AMBULANCE', capabilities: ['BLS'] }],
        },
        owner: { name: 'Owner Person', email: 'owner@test-rapid.example', phone: '+91 90000 99998', password: 'Owner1234' },
      });
    expect(reg.status).toBe(201);
    expect(reg.body.data.verificationStatus).toBe('PENDING_VERIFICATION');
    const orgId = reg.body.data.organizationId;
    const ownerToken = reg.body.data.accessToken;

    const publicList = await request(app).get('/api/services/providers?category=AMBULANCE');
    expect(publicList.body.data.map((o: { id: number }) => o.id)).not.toContain(orgId);
    expect((await request(app).get(`/api/services/providers/${orgId}`)).status).toBe(404);

    // Pending organisation can add a unit, but cannot accept work or simulate.
    const unit = await request(app).post('/api/units').set(auth(ownerToken)).send({ callSign: 'TR-1', categoryCode: 'AMBULANCE', unitType: 'BLS ambulance', capabilities: ['BLS'], baseLat: loc.lat, baseLng: loc.lng });
    expect(unit.status).toBe(201);
    expect((await request(app).post('/api/requests/1/accept').set(auth(ownerToken))).status).toBe(403);

    const pending = await request(app).get('/api/admin/providers/pending').set(auth(adminToken));
    expect(pending.body.data.map((o: { id: number }) => o.id)).toContain(orgId);

    const verify = await request(app).put(`/api/admin/providers/${orgId}/verify`).set(auth(adminToken)).send({ note: 'Documents checked' });
    expect(verify.status).toBe(200);
    expect(verify.body.data.verificationStatus).toBe('VERIFIED');
    const afterList = await request(app).get('/api/services/providers?category=AMBULANCE');
    expect(afterList.body.data.map((o: { id: number }) => o.id)).toContain(orgId);

    // Suspend again so it doesn't affect other tests' rankings; it must disappear immediately.
    expect((await request(app).put(`/api/admin/providers/${orgId}/suspend`).set(auth(adminToken)).send({})).status).toBe(200);
    const suspended = await request(app).get('/api/services/providers?category=AMBULANCE');
    expect(suspended.body.data.map((o: { id: number }) => o.id)).not.toContain(orgId);
    const audit = getDb().all(`SELECT action FROM audit_logs WHERE entity_type = 'organization' AND entity_id = ?`, [String(orgId)]).map((r) => r.action);
    expect(audit).toEqual(expect.arrayContaining(['PROVIDER_REGISTERED', 'PROVIDER_VERIFIED', 'PROVIDER_SUSPENDED']));
  });

  it('lets providers update availability (with timestamp history)', async () => {
    const res = await request(app).put('/api/providers/availability').set(auth(ambulanceToken)).send({ status: 'BUSY' });
    expect(res.body.data.availability).toBe('BUSY');
    expect(res.body.data.availabilityUpdatedAt).toBeTruthy();
    await request(app).put('/api/providers/availability').set(auth(ambulanceToken)).send({ status: 'AVAILABLE' });
    const history = getDb().get<{ n: number }>(`SELECT COUNT(*) AS n FROM availability_records WHERE status = 'BUSY'`)!;
    expect(history.n).toBeGreaterThan(0);
  });
});

describe('routing APIs', () => {
  it('computes a Dijkstra route on the real road graph and records it', async () => {
    const res = await request(app).post('/api/routes/shortest').set(auth(userToken)).send({ from: pointAt(0.2, 0.2), to: pointAt(0.8, 0.8) });
    expect(res.status).toBe(200);
    const r = res.body.data;
    expect(r.found).toBe(true);
    expect(r.distanceM).toBeGreaterThan(0);
    expect(r.geometry.length).toBeGreaterThan(5);
    const stored = await request(app).get(`/api/routes/${r.id}`).set(auth(adminToken));
    expect(stored.body.data.found).toBe(true);
  });

  it('compares straight-line, shortest-distance and fastest-time routes', async () => {
    const res = await request(app).post('/api/routes/compare').send({ from: pointAt(0.1, 0.5), to: pointAt(0.9, 0.5) });
    const d = res.body.data;
    expect(d.shortestDistance.distanceM).toBeLessThanOrEqual(d.fastestTime.distanceM + 1);
    expect(d.fastestTime.durationS).toBeLessThanOrEqual(d.shortestDistance.durationS + 1);
    expect(d.shortestDistance.distanceM).toBeGreaterThanOrEqual(d.straightLineM);
  });

  it('rejects locations outside the loaded road network', async () => {
    const res = await request(app).get('/api/services/nearby?lat=28.61&lng=77.2&category=AMBULANCE');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('OUTSIDE_COVERAGE');
  });

  it('nearby search ranks only verified, eligible providers by road ETA', async () => {
    const p = incident();
    const res = await request(app).get(`/api/services/nearby?lat=${p.lat}&lng=${p.lng}&category=MEDICAL&capabilities=ALS`);
    const ranked = res.body.data.ranked;
    expect(ranked.length).toBeGreaterThan(0);
    for (let i = 1; i < ranked.length; i++) expect(ranked[i].etaSeconds).toBeGreaterThanOrEqual(ranked[i - 1].etaSeconds - 1);
    expect(ranked.every((r: { verified: boolean }) => r.verified)).toBe(true);
    expect(ranked[0].reason).toMatch(/Recommended because/);
  });
});

describe('emergency request workflow', () => {
  it('creates a request, offers it to the top provider, and the provider accepts', async () => {
    const data = await createMedicalRequest();
    const req = data.request;
    expect(req.status).toBe('OFFERED');
    expect(req.pendingOffer).toBeTruthy();

    const providerToken = (await pendingOfferOwnerToken(req.id))!;
    const dash = await request(app).get('/api/providers/dashboard').set(auth(providerToken));
    expect(dash.body.data.pendingOffers.map((o: { requestId: number }) => o.requestId)).toContain(req.id);

    const accepted = await request(app).post(`/api/requests/${req.id}/accept`).set(auth(providerToken));
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.status).toBe('ACCEPTED');
    expect(accepted.body.data.assignment.unit.callSign).toBeTruthy();
    expect(accepted.body.data.destination).toBeTruthy(); // second leg: recommended hospital

    // Accepting twice must fail: no duplicate assignment.
    expect((await request(app).post(`/api/requests/${req.id}/accept`).set(auth(providerToken))).status).toBe(409);

    const view = await request(app).get(`/api/requests/${req.id}`).set(auth(userToken));
    expect(view.body.data.tracking.etaSeconds).toBeGreaterThan(0);
    expect(view.body.data.timeline.map((t: { action: string }) => t.action)).toEqual(expect.arrayContaining(['REQUEST_CREATED', 'OFFER_SENT', 'REQUEST_ACCEPTED']));

    // Clean up: cancel to free the unit.
    expect((await request(app).post(`/api/requests/${req.id}/cancel`).set(auth(userToken)).send({ reason: 'test cleanup' })).body.data.status).toBe('CANCELLED');
  });

  it('moves to the next provider after a rejection and after an offer expires', async () => {
    const { request: req } = await createMedicalRequest();
    const first = getDb().get(`SELECT org_id, unit_id FROM request_offers WHERE request_id = ? AND status = 'PENDING'`, [req.id])!;
    const firstToken = (await pendingOfferOwnerToken(req.id))!;
    const rej = await request(app).post(`/api/requests/${req.id}/reject`).set(auth(firstToken)).send({ reason: 'Crew busy' });
    expect(rej.status).toBe(200);
    const second = getDb().get(`SELECT id, org_id, unit_id, rank FROM request_offers WHERE request_id = ? AND status = 'PENDING'`, [req.id])!;
    expect(second.unit_id).not.toBe(first.unit_id);
    expect(second.rank).toBe(2);

    // The rejecting provider has lost access to the request (and its location).
    if (second.org_id !== first.org_id) expect((await request(app).get(`/api/requests/${req.id}`).set(auth(firstToken))).status).toBe(403);

    expireOffer(second.id);
    const third = getDb().get(`SELECT rank FROM request_offers WHERE request_id = ? AND status = 'PENDING'`, [req.id]);
    const status = getDb().get(`SELECT status FROM emergency_requests WHERE id = ?`, [req.id])!.status;
    expect(third ? third.rank === 3 : status === 'NO_PROVIDER').toBe(true);
    await request(app).post(`/api/requests/${req.id}/cancel`).set(auth(userToken)).send({});
  });

  it('marks NO_PROVIDER when nobody eligible is available', async () => {
    const res = await request(app).post('/api/requests').set(auth(userToken)).send({ categoryCode: 'AMBULANCE', location: incident(), capabilities: ['NEONATAL', 'TELEPORT'] });
    expect(res.status).toBe(201);
    expect(res.body.data.request.status).toBe('NO_PROVIDER');
  });

  it('tracks location updates, updates ETA, detects deviation and arrival, then completes', async () => {
    const { request: req } = await createMedicalRequest();
    const providerToken = (await pendingOfferOwnerToken(req.id))!;
    const acc = await request(app).post(`/api/requests/${req.id}/accept`).set(auth(providerToken));
    const unitId = acc.body.data.assignment.unit.id;
    const t0 = getTrackingSnapshot(req.id)!;
    const geom = t0.routeGeometry;

    // Move halfway along the route via the HTTP location API.
    const mid = geom[Math.floor(geom.length / 2)];
    const loc = await request(app).put(`/api/units/${unitId}/location`).set(auth(providerToken)).send({ lat: mid[0], lng: mid[1], source: 'GPS' });
    expect(loc.status).toBe(200);
    expect(loc.body.data.tracking.etaSeconds).toBeLessThan(t0.etaSeconds);
    expect((await request(app).get(`/api/requests/${req.id}`).set(auth(userToken))).body.data.status).toBe('EN_ROUTE');

    // Jump well off the route → Dijkstra recalculates from the new position.
    const off = handleLocation(unitId, pointAt(0.05, 0.95), 'GPS')!;
    expect(off.trigger).toBe('REROUTED_DEVIATION');

    // Arrive at the incident → status becomes ARRIVED automatically.
    handleLocation(unitId, incident(), 'GPS');
    expect(getDb().get('SELECT status FROM emergency_requests WHERE id = ?', [req.id])!.status).toBe('ARRIVED');

    // Invalid transition is refused; valid ones work.
    expect((await request(app).put(`/api/requests/${req.id}/status`).set(auth(providerToken)).send({ status: 'EN_ROUTE' })).status).toBe(409);
    expect((await request(app).put(`/api/requests/${req.id}/status`).set(auth(providerToken)).send({ status: 'TRANSPORTING' })).body.data.tracking.phase).toBe('TO_DESTINATION');
    const done = await request(app).put(`/api/requests/${req.id}/status`).set(auth(providerToken)).send({ status: 'COMPLETED' });
    expect(done.body.data.status).toBe('COMPLETED');
    expect(getDb().get('SELECT status FROM emergency_units WHERE id = ?', [unitId])!.status).toBe('AVAILABLE');
    expect(getDb().get<{ n: number }>('SELECT COUNT(*) AS n FROM vehicle_locations WHERE request_id = ?', [req.id])!.n).toBeGreaterThan(0);
    await request(app).post(`/api/units/${unitId}/return-to-base`).set(auth(providerToken));
  });

  it('simulates vehicle movement along the route in demo mode', async () => {
    const { request: req } = await createMedicalRequest();
    const providerToken = (await pendingOfferOwnerToken(req.id))!;
    const acc = await request(app).post(`/api/requests/${req.id}/accept`).set(auth(providerToken));
    const unitId = acc.body.data.assignment.unit.id;
    const start = getTrackingSnapshot(req.id)!;
    expect((await request(app).post(`/api/units/${unitId}/simulate`).set(auth(providerToken)).send({ action: 'start', speedup: 20 })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 400));
    const now = getTrackingSnapshot(req.id)!;
    expect(now.simulated).toBe(true);
    expect(now.etaSeconds).toBeLessThan(start.etaSeconds);
    await request(app).post(`/api/units/${unitId}/simulate`).set(auth(providerToken)).send({ action: 'stop' });
    await request(app).post(`/api/requests/${req.id}/cancel`).set(auth(userToken)).send({});
    expect(getDb().get('SELECT status FROM emergency_units WHERE id = ?', [unitId])!.status).toBe('AVAILABLE');
    await request(app).post(`/api/units/${unitId}/return-to-base`).set(auth(providerToken));
  });

  it('supports guest requests with a private tracking token', async () => {
    const res = await request(app).post('/api/requests').send({ categoryCode: 'FIRE', location: incident(), description: 'Smoke from kitchen', guest: { name: 'Guest Caller', phone: '+91 91234 56789' } });
    expect(res.status).toBe(201);
    const { request: req, guestToken } = res.body.data;
    expect(guestToken).toBeTruthy();
    expect((await request(app).get(`/api/requests/${req.id}`)).status).toBe(403);
    expect((await request(app).get(`/api/requests/${req.id}`).set('X-Guest-Token', 'wrong')).status).toBe(403);
    const ok = await request(app).get(`/api/requests/${req.id}`).set('X-Guest-Token', guestToken);
    expect(ok.status).toBe(200);
    expect(ok.body.data.access).toBe('OWNER');
    const cancel = await request(app).post(`/api/requests/${req.id}/cancel`).set('X-Guest-Token', guestToken).send({ reason: 'Resolved' });
    expect(cancel.body.data.status).toBe('CANCELLED');
  });

  it('does not let other users or unrelated providers see a request', async () => {
    const { request: req } = await createMedicalRequest();
    const other = await login(app, 'user2@responlink.demo');
    const fire = await login(app, 'fire@responlink.demo');
    expect((await request(app).get(`/api/requests/${req.id}`).set(auth(other))).status).toBe(403);
    expect((await request(app).get(`/api/requests/${req.id}`).set(auth(fire))).status).toBe(403);
    expect((await request(app).post(`/api/requests/${req.id}/cancel`).set(auth(other)).send({})).status).toBe(403);
    expect((await request(app).post(`/api/requests/${req.id}/accept`).set(auth(fire))).status).toBe(409);
    await request(app).post(`/api/requests/${req.id}/cancel`).set(auth(userToken)).send({});
  });

  it('lists a user’s request history', async () => {
    const res = await request(app).get('/api/requests').set(auth(userToken));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(3);
  });

  it('admin can create a simulated traffic snapshot that changes route weights', async () => {
    const before = await request(app).post('/api/routes/compare').send({ from: pointAt(0.1, 0.1), to: pointAt(0.9, 0.9) });
    const snap = await request(app).post('/api/admin/traffic').set(auth(adminToken)).send({ preset: 'PEAK', seed: 1, hotspots: [{ ...pointAt(0.5, 0.5), radiusM: 800, factor: 0.2 }] });
    expect(snap.status).toBe(201);
    expect(snap.body.data.source).toBe('SIMULATED');
    const after = await request(app).post('/api/routes/compare').send({ from: pointAt(0.1, 0.1), to: pointAt(0.9, 0.9) });
    expect(after.body.data.fastestTime.durationS).toBeGreaterThan(before.body.data.fastestTime.durationS);
    expect(after.body.data.fastestTime.trafficSnapshotId).toBe(snap.body.data.id);
  });
});
