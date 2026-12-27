import type { OrderEventType } from '@contract';
import type { Database, Transaction } from '../db/client.js';
import { orderEvents } from '../db/schema.js';

export async function record(
  db: Database | Transaction,
  orderId: string,
  type: OrderEventType,
  actorId: string | null = null,
): Promise<void> {
  await db.insert(orderEvents).values({ orderId, type, actorId });
}
