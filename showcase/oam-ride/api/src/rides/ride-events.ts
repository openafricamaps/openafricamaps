import type { RideStatus } from '@contract';
import type { Transaction } from '../db/client.js';
import { rideEvents } from '../db/schema.js';

/** Chaque changement d'état laisse une ligne, écrite dans la même transaction. */
export async function recordEvent(
  tx: Transaction,
  rideId: string,
  status: RideStatus,
  actorId: string | null,
  note: string | null = null,
): Promise<void> {
  await tx.insert(rideEvents).values({ rideId, status, actorId, note });
}
