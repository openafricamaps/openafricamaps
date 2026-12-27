import 'server-only';
import { and, asc, eq, gt, or, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { contribution } from '@/db/schema';
import type { Place } from '@/domain/place';
import { directory } from '@/sources/directory';
import { SourceUnavailable } from '@/sources/place-source';
import { fieldsOf, type ContributionRow } from './contributions';
import { lookAlikes } from './geo';

/** De quoi décider : la fiche d'aujourd'hui, les lieux proches, l'historique. */
export async function reviewContext(row: ContributionRow) {
  const [current, twins, [history], next] = await Promise.all([
    row.placeId
      ? directory.get(row.placeId).catch((error: unknown) => {
          if (error instanceof SourceUnavailable) return 'down' as const;
          throw error;
        })
      : null,
    row.kind === 'new_place' && row.status === 'pending'
      ? lookAlikes(row.placeName, row.category, row.location)
      : { places: [] as Place[], complete: true },
    db()
      .select({
        sent: sql<number>`count(*)::int`,
        accepted: sql<number>`count(*) filter (where ${contribution.status} = 'accepted')::int`,
        rejected: sql<number>`count(*) filter (where ${contribution.status} = 'rejected')::int`,
      })
      .from(contribution)
      .where(eq(contribution.authorId, row.authorId)),
    nextPending(row),
  ]);
  return {
    current: current && typeof current === 'object' ? fieldsOf(current) : null,
    currentState: current === 'down' || current === 'hidden' ? current : null,
    twins,
    history: history ?? { sent: 0, accepted: 0, rejected: 0 },
    next,
  };
}

/** La suivante dans la file, pour répondre sans revenir à la liste. */
async function nextPending(row: ContributionRow): Promise<string | null> {
  const [next] = await db()
    .select({ id: contribution.id })
    .from(contribution)
    .where(
      and(
        eq(contribution.status, 'pending'),
        or(
          gt(contribution.createdAt, row.createdAt),
          and(eq(contribution.createdAt, row.createdAt), gt(contribution.id, row.id)),
        ),
      ),
    )
    .orderBy(asc(contribution.createdAt), asc(contribution.id))
    .limit(1);
  return next?.id ?? null;
}
