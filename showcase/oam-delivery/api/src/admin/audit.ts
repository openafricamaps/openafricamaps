import type { Database, Transaction } from '../db/client.js';
import { auditLog } from '../db/schema.js';

export type AuditAction =
  | 'admin.created'
  | 'shop.created'
  | 'shop.approved'
  | 'shop.refused'
  | 'courier.approved'
  | 'courier.refused'
  | 'user.suspended'
  | 'user.restored'
  | 'order.cancelled'
  | 'order.closed'
  | 'tariff.changed';

/** Écrit dans la même transaction que ce qu'elle raconte : l'une ne va pas sans l'autre. */
export async function audit(
  db: Database | Transaction,
  actorId: string,
  action: AuditAction,
  target: string,
  details?: string | null,
): Promise<void> {
  await db.insert(auditLog).values({ actorId, action, target, details });
}
