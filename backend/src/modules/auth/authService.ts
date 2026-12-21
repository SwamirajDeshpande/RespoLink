import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../../config';
import { getDb, nowIso } from '../../db/database';
import { conflict, unauthorized } from '../../utils/http';

export type Role = 'USER' | 'PROVIDER' | 'ADMIN';
export type StaffRole = 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'FACILITY_STAFF';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  status: 'ACTIVE' | 'SUSPENDED';
  staff: null | {
    orgId: number;
    staffRole: StaffRole;
    orgName: string;
    orgType: string;
    orgVerification: string;
  };
}

export const hashPassword = (plain: string) => bcrypt.hash(plain, config.auth.bcryptRounds);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

export function loadAuthUser(userId: number): AuthUser | null {
  const db = getDb();
  const u = db.get('SELECT id, name, email, phone, role, status FROM users WHERE id = ?', [userId]);
  if (!u) return null;
  const s = db.get(
    `SELECT ps.org_id, ps.staff_role, o.name AS org_name, o.org_type, o.verification_status
       FROM provider_staff ps JOIN provider_organizations o ON o.id = ps.org_id WHERE ps.user_id = ?`,
    [userId],
  );
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    status: u.status,
    staff: s ? { orgId: s.org_id, staffRole: s.staff_role, orgName: s.org_name, orgType: s.org_type, orgVerification: s.verification_status } : null,
  };
}

export function signAccessToken(user: Pick<AuthUser, 'id' | 'role'>): string {
  return jwt.sign({ sub: String(user.id), role: user.role }, config.auth.jwtSecret, {
    expiresIn: config.auth.accessTokenTtlSeconds,
    issuer: 'responlink',
  });
}

export function verifyAccessToken(token: string): { userId: number; role: Role } {
  try {
    const payload = jwt.verify(token, config.auth.jwtSecret, { issuer: 'responlink' }) as jwt.JwtPayload;
    return { userId: Number(payload.sub), role: payload.role as Role };
  } catch {
    throw unauthorized('Session expired or invalid. Please sign in again.');
  }
}

export function issueRefreshToken(userId: number): { token: string; expiresAt: string } {
  const token = randomToken(48);
  const expiresAt = new Date(Date.now() + config.auth.refreshTokenTtlDays * 86_400_000).toISOString();
  getDb().run('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [userId, sha256(token), expiresAt]);
  return { token, expiresAt };
}

/** Rotate: the presented refresh token is revoked and a new one issued. */
export function rotateRefreshToken(token: string): { userId: number; token: string; expiresAt: string } {
  const db = getDb();
  return db.tx(() => {
    const row = db.get('SELECT * FROM refresh_tokens WHERE token_hash = ?', [sha256(token)]);
    if (!row || row.revoked_at || row.expires_at < nowIso()) throw unauthorized('Refresh token invalid or expired');
    db.run('UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?', [nowIso(), row.id]);
    const next = issueRefreshToken(row.user_id);
    return { userId: row.user_id, ...next };
  });
}

export function revokeRefreshToken(token: string): void {
  getDb().run('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL', [nowIso(), sha256(token)]);
}

export async function createUser(input: { name: string; email: string; phone?: string | null; password: string; role: Role }): Promise<number> {
  const db = getDb();
  if (db.get('SELECT 1 FROM users WHERE email = ?', [input.email])) throw conflict('An account with this email already exists');
  const hash = await hashPassword(input.password);
  return db.run('INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)', [
    input.name,
    input.email.toLowerCase(),
    input.phone ?? null,
    hash,
    input.role,
  ]).lastInsertRowid;
}

export async function authenticateCredentials(email: string, password: string): Promise<AuthUser> {
  const row = getDb().get('SELECT id, password_hash, status FROM users WHERE email = ?', [email.toLowerCase()]);
  // Always run bcrypt to keep timing similar for unknown emails.
  const valid = await verifyPassword(password, row?.password_hash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva');
  if (!row || !valid) throw unauthorized('Incorrect email or password');
  if (row.status !== 'ACTIVE') throw unauthorized('This account is suspended. Contact the platform administrator.');
  return loadAuthUser(row.id)!;
}
