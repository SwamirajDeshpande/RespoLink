import { getDb } from '../db/database';
import { realtime } from '../sockets/realtime';

export interface NotificationInput {
  userId: number;
  requestId?: number | null;
  type: string;
  title: string;
  body?: string;
}

/** Persist a notification (so it survives reconnects) and push it live to the user's room. */
export function notify(n: NotificationInput): void {
  const id = getDb().run('INSERT INTO notifications (user_id, request_id, type, title, body) VALUES (?, ?, ?, ?, ?)', [
    n.userId,
    n.requestId ?? null,
    n.type,
    n.title,
    n.body ?? '',
  ]).lastInsertRowid;
  realtime.toUser(n.userId, 'notification', { id, ...n, createdAt: new Date().toISOString() });
}

/** Notify every staff member of an organisation (optionally only some staff roles). */
export function notifyOrgStaff(orgId: number, n: Omit<NotificationInput, 'userId'>, roles?: string[]): void {
  const staff = getDb().all<{ user_id: number; staff_role: string }>('SELECT user_id, staff_role FROM provider_staff WHERE org_id = ?', [orgId]);
  for (const s of staff) if (!roles || roles.includes(s.staff_role)) notify({ ...n, userId: s.user_id });
}
