import { getDb } from '../db/database';

/** Append-only audit trail for administrative and assignment actions. */
export function audit(actorUserId: number | null | undefined, action: string, entityType: string, entityId: string | number | null, details: Record<string, unknown> = {}): void {
  getDb().run('INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?)', [
    actorUserId ?? null,
    action,
    entityType,
    entityId == null ? null : String(entityId),
    JSON.stringify(details),
  ]);
}
