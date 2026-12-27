import 'server-only';
import { lt, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { quota } from '@/db/schema';

const HOUR = 3600_000;

export class TooMany extends Error {
  constructor(readonly retryAt: Date) {
    super('Trop d’envois');
    this.name = 'TooMany';
  }
}

/** Compte un envoi, et refuse au-delà de `max` dans l'heure en cours. */
export async function spend(key: string, max: number, now = new Date()): Promise<void> {
  const windowStart = new Date(Math.floor(now.getTime() / HOUR) * HOUR);
  const [row] = await db()
    .insert(quota)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [quota.key, quota.windowStart],
      set: { count: sql`${quota.count} + 1` },
    })
    .returning({ count: quota.count });
  if ((row?.count ?? 0) > max) throw new TooMany(new Date(windowStart.getTime() + HOUR));
  if (row?.count === 1) {
    await db().delete(quota).where(lt(quota.windowStart, new Date(now.getTime() - 24 * HOUR)));
  }
}

// ── Lectures ────────────────────────────────────────────────────────────────

const reads = new Map<string, { count: number; until: number }>();

/**
 * Limite les lectures qui interrogent OpenAfricaMaps, par adresse IP et par
 * minute. Le compte est en mémoire : avec plusieurs instances, chacune a le
 * sien, et la vraie limite se règle dans le serveur mandataire.
 */
export function allowRead(ip: string, max: number, now = Date.now()): boolean {
  if (reads.size > 5_000) {
    for (const [key, entry] of reads) if (entry.until < now) reads.delete(key);
  }
  const entry = reads.get(ip);
  if (!entry || entry.until < now) {
    reads.set(ip, { count: 1, until: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}
