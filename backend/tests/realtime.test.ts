/**
 * End-to-end real-time test: a "phone" (user socket) and a "laptop" (provider socket)
 * connect to the same server; changes on one appear on the other through Socket.IO.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getDb } from '../src/db/database';
import { clearOfferTimers } from '../src/modules/requests/requestService';
import { stopAllSimulations } from '../src/modules/tracking/trackingService';
import { createSocketServer } from '../src/sockets';
import { attachIo } from '../src/sockets/realtime';
import { auth, login, pointAt, setupApp, type App } from './helpers';

let app: App;
let server: http.Server;
let url: string;
const sockets: Socket[] = [];

function open(authPayload: Record<string, string>): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = connect(url, { auth: authPayload, transports: ['websocket'], forceNew: true });
    sockets.push(s);
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

function next<T = unknown>(s: Socket, event: string, pred: (p: T) => boolean = () => true, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeoutMs);
    const fn = (p: T) => {
      if (!pred(p)) return;
      clearTimeout(t);
      s.off(event, fn);
      resolve(p);
    };
    s.on(event, fn);
  });
}

beforeAll(async () => {
  app = await setupApp();
  server = http.createServer(app);
  createSocketServer(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  sockets.forEach((s) => s.close());
  stopAllSimulations();
  clearOfferTimers();
  attachIo(null);
  await new Promise((r) => server.close(r));
});

describe('real-time synchronisation between devices', () => {
  it('rejects sockets with an invalid token', async () => {
    await expect(open({ token: 'not-a-jwt' })).rejects.toThrow();
  });

  it('delivers offer, acceptance and live tracking events to the right devices only', async () => {
    const userToken = await login(app, 'user@responlink.demo');
    const otherToken = await login(app, 'user2@responlink.demo');
    const phone = await open({ token: userToken });
    const stranger = await open({ token: otherToken });

    // Create the request first so we know which organisation is offered it.
    const created = await request(app).post('/api/requests').set(auth(userToken)).send({ categoryCode: 'AMBULANCE', location: pointAt(0.5, 0.5), capabilities: ['BLS'] });
    const req = created.body.data.request;
    const offer = getDb().get(
      `SELECT u.email FROM request_offers o JOIN provider_organizations org ON org.id = o.org_id JOIN users u ON u.id = org.owner_user_id WHERE o.request_id = ? AND o.status = 'PENDING'`,
      [req.id],
    )!;
    const providerToken = await login(app, offer.email);
    const laptop = await open({ token: providerToken });

    // Phone subscribes to its request room; the stranger is refused.
    const sub = await phone.emitWithAck('request:subscribe', { requestId: req.id });
    expect(sub.ok).toBe(true);
    expect((await stranger.emitWithAck('request:subscribe', { requestId: req.id })).ok).toBe(false);

    // Laptop accepts → phone receives request:updated (ACCEPTED) and tracking:update.
    const statusEvt = next<{ status: string }>(phone, 'request:updated', (p) => p.status === 'ACCEPTED');
    const trackEvt = next<{ etaSeconds: number }>(phone, 'tracking:update');
    const notifEvt = next<{ type: string }>(phone, 'notification', (n) => n.type === 'ACCEPTED');
    const t0 = Date.now();
    await request(app).post(`/api/requests/${req.id}/accept`).set(auth(providerToken));
    expect((await statusEvt).status).toBe('ACCEPTED');
    expect((await trackEvt).etaSeconds).toBeGreaterThan(0);
    expect((await notifEvt).type).toBe('ACCEPTED');
    expect(Date.now() - t0).toBeLessThan(2000);

    // Provider device shares a location → phone sees the vehicle move.
    const view = await request(app).get(`/api/requests/${req.id}`).set(auth(userToken));
    const unitId = view.body.data.assignment.unit.id;
    const g = view.body.data.tracking.routeGeometry;
    const moved = next<{ unit: { lat: number }; etaSeconds: number }>(phone, 'tracking:update', (p) => Math.abs(p.unit.lat - g[Math.floor(g.length / 2)][0]) < 1e-6);
    await request(app).put(`/api/units/${unitId}/location`).set(auth(providerToken)).send({ lat: g[Math.floor(g.length / 2)][0], lng: g[Math.floor(g.length / 2)][1] });
    const m = await moved;
    expect(m.etaSeconds).toBeLessThan(view.body.data.tracking.etaSeconds);

    // The unrelated user never received anything about this request.
    let leaked = false;
    stranger.on('tracking:update', () => (leaked = true));
    stranger.on('request:updated', () => (leaked = true));
    const cancelled = next<{ status: string }>(laptop, 'request:updated', (p) => p.status === 'CANCELLED');
    await request(app).post(`/api/requests/${req.id}/cancel`).set(auth(userToken)).send({ reason: 'done' });
    expect((await cancelled).status).toBe('CANCELLED');
    expect(leaked).toBe(false);
  });

  it('pushes new offers to the provider dashboard in real time', async () => {
    const userToken = await login(app, 'user@responlink.demo');
    const fireToken = await login(app, 'fire@responlink.demo');
    const laptop = await open({ token: fireToken });
    const offerEvt = next<{ requestId: number; incident: { lat: number } }>(laptop, 'offer:new');
    const created = await request(app).post('/api/requests').set(auth(userToken)).send({ categoryCode: 'FIRE', location: pointAt(0.5, 0.5), description: 'Kitchen fire' });
    const offer = await offerEvt;
    expect(offer.requestId).toBe(created.body.data.request.id);
    expect(offer.incident.lat).toBeCloseTo(pointAt(0.5, 0.5).lat, 5);
    await request(app).post(`/api/requests/${offer.requestId}/cancel`).set(auth(userToken)).send({});
  });
});
