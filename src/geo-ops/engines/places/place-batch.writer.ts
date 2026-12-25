import type { Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { upsertPlaceBatch } from '../../../sync/places/place-batch-upsert';
import { resolveGeoBatch } from '../../../sync/places/place-geo-batch';
import { type PreparedPlace } from '../../../sync/places/prepared-place';
import type { ImportContext, ImportOutcome } from '../import-engine.types';

/** Writes one batch of places, with the administrative attachment of the whole batch resolved in one query. */
export async function writeBatch(
  prisma: PrismaService,
  logger: Logger,
  batch: PreparedPlace[],
  categories: Map<string, string>,
  context: ImportContext,
  outcome: ImportOutcome,
): Promise<void> {
  try {
    const geo = await resolveGeoBatch(prisma, batch, context.countryId);
    const written = await upsertPlaceBatch(prisma, {
      places: batch,
      geo,
      categoryIds: categoryIdsOf(batch, categories),
      countryId: context.countryId,
      syncedAt: context.runStartedAt,
    });
    outcome.created += written.inserted;
    outcome.updated += written.updated;
    outcome.skipped += written.outside;
  } catch (error) {
    outcome.failed += batch.length;
    logger.warn(`Batch of ${batch.length} place(s) skipped: ${String(error)}`);
  }
}

export async function categoryIdsBySlug(
  prisma: PrismaService,
): Promise<Map<string, string>> {
  const rows = await prisma.category.findMany({
    select: { id: true, slug: true },
  });
  return new Map(rows.map((r) => [r.slug, r.id]));
}

/** Category id of each place, in order; null for a stop kept as a landmark. */
export function categoryIdsOf(
  places: PreparedPlace[],
  categories: Map<string, string>,
): Array<string | null> {
  return places.map(
    ({ categorySlug }) =>
      (categorySlug && categories.get(categorySlug)) || null,
  );
}
