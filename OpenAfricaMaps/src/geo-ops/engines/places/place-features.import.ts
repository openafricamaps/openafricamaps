import type { Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { readFeatures } from '../../../sync/pbf/features';
import { deleteStalePlaces } from '../../../sync/places/place-batch-upsert';
import { type PreparedPlace } from '../../../sync/places/prepared-place';
import type { ImportContext, ImportOutcome } from '../import-engine.types';
import { categoryIdsBySlug, writeBatch } from './place-batch.writer';
import { prepareFeature } from './place-feature';

const BATCH_SIZE = 500;

/**
 * Classifies the elements exported by osmium and writes them in batches.
 * When every batch succeeded, places that the extract no longer contains are
 * deleted: the database then mirrors OpenStreetMap exactly.
 */
export async function writePlaceFeatures(
  prisma: PrismaService,
  logger: Logger,
  input: {
    context: ImportContext;
    geojsonPath: string;
    outcome: ImportOutcome;
  },
): Promise<void> {
  const { context, geojsonPath, outcome } = input;
  await context.log('Classifying and writing places…');

  const categories = await categoryIdsBySlug(prisma);
  const knownSlugs = new Set(categories.keys());
  const seen = new Set<string>();
  let batch: PreparedPlace[] = [];

  for await (const feature of readFeatures(geojsonPath)) {
    outcome.processed += 1;

    const prepared = prepareFeature(feature, knownSlugs);
    if (!prepared) {
      outcome.skipped += 1;
      continue;
    }
    // An element matched by several selectors comes back several times; two
    // rows with the same key in one INSERT would make the upsert fail.
    if (seen.has(prepared.id)) continue;
    seen.add(prepared.id);

    batch.push(prepared);
    if (batch.length >= BATCH_SIZE) {
      await writeBatch(prisma, logger, batch, categories, context, outcome);
      batch = [];
    }
  }
  if (batch.length > 0) {
    await writeBatch(prisma, logger, batch, categories, context, outcome);
  }

  if (outcome.failed === 0) {
    outcome.deleted = await deleteStalePlaces(
      prisma,
      context.countryId,
      context.runStartedAt,
      'OSM',
    );
  } else {
    await context.log(
      `${outcome.failed} place(s) failed: stale places were kept.`,
      'warn',
    );
  }
}
