import { GeoJobStatus, GeoJobType, Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { JobStep } from '../jobs/job-steps';

/** In `geo_jobs.params`: the extract a country import read. */
interface ImportedExtractParams {
  extractTimestamp?: string;
  boundariesOnly?: boolean;
}

/** Notes which extract this import reads, for the next one if it fails. */
export async function rememberExtract(
  prisma: PrismaService,
  jobId: string,
  timestamp: Date | null,
): Promise<void> {
  if (!timestamp) return;
  const job = await prisma.geoJob.findUniqueOrThrow({
    where: { id: jobId },
    select: { params: true },
  });
  await prisma.geoJob.update({
    where: { id: jobId },
    data: {
      params: {
        ...(job.params as Prisma.JsonObject | null),
        extractTimestamp: timestamp.toISOString(),
      },
    },
  });
}

/**
 * The steps this import does not need to do again: those its previous attempt
 * finished before it failed, from the same extract. A finished step is saved
 * in the database, so nothing is lost by keeping it.
 */
export async function finishedSteps(
  prisma: PrismaService,
  jobId: string,
  countryId: string,
  timestamp: Date | null,
): Promise<ReadonlySet<string>> {
  const previous = await prisma.geoJob.findFirst({
    where: {
      countryId,
      type: GeoJobType.IMPORT_COUNTRY,
      id: { not: jobId },
      status: { not: GeoJobStatus.CANCELLED },
    },
    orderBy: { createdAt: 'desc' },
    select: { status: true, params: true, steps: true },
  });
  const params = previous?.params as ImportedExtractParams | null | undefined;
  if (
    !timestamp ||
    previous?.status !== GeoJobStatus.FAILED ||
    params?.boundariesOnly ||
    params?.extractTimestamp !== timestamp.toISOString()
  ) {
    return new Set();
  }

  const steps = (previous.steps as unknown as JobStep[] | null) ?? [];
  const kept = new Set(
    steps
      .filter(({ key, status }) => status === 'done' && RESUMABLE.includes(key))
      .map(({ key }) => key),
  );
  // Both are read from the temporary tables, which a failure removes.
  if (kept.size === RESUMABLE.length) kept.add('staging');
  return kept;
}

const RESUMABLE = ['localities', 'streets'];
