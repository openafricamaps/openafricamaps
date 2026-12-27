import type { Transaction } from '../db/client.js';
import { auditLog } from '../db/schema.js';

export type AuditAction =
  | 'driver.approved'
  | 'driver.rejected'
  | 'driver.suspended'
  | 'driver.reinstated'
  | 'user.suspended'
  | 'user.reinstated'
  | 'fare.changed'
  | 'ride.cancelled';

/** Écrit dans la même transaction que l'action : l'une ne va pas sans l'autre. */
export async function audit(
  tx: Transaction,
  actorId: string,
  action: AuditAction,
  target: string,
  detail: Record<string, unknown> | null = null,
): Promise<void> {
  await tx.insert(auditLog).values({ actorId, action, target, detail });
}
