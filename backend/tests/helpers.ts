import request from 'supertest';
import { createApp } from '../src/app';
import { bootstrap } from '../src/bootstrap';
import { DEMO_PASSWORDS } from '../src/db/seed';
import { routingEngine } from '../src/services/routingEngine';

export async function setupApp() {
  await bootstrap({ seedDemo: true });
  return createApp();
}

export type App = Awaited<ReturnType<typeof setupApp>>;

export async function login(app: App, email: string, password?: string): Promise<string> {
  const pw = password ?? (email.startsWith('admin') ? DEMO_PASSWORDS.admin : email.startsWith('user') ? DEMO_PASSWORDS.user : DEMO_PASSWORDS.provider);
  const res = await request(app).post('/api/auth/login').send({ email, password: pw });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${JSON.stringify(res.body)}`);
  return res.body.data.accessToken as string;
}

/** A point inside the loaded road network (relative position in its bounding box). */
export function pointAt(fx: number, fy: number) {
  const b = routingEngine.bounds;
  return { lat: b.south + (b.north - b.south) * fy, lng: b.west + (b.east - b.west) * fx };
}

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
