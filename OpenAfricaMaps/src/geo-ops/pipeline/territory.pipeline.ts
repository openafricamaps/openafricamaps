import { CountryStatus } from '@prisma/client';
import { ensureExtract, type ExtractInfo } from '../../sync/pbf/extract';
import { prepareTools } from '../../tools/tool-runner';
import { emptyOutcome } from '../engines/import-engine.types';
import { importLocalities } from '../engines/osm2pgsql/staging-localities.import';
import { loadIntoStaging } from '../engines/osm2pgsql/staging-loader';
import { importStreets } from '../engines/osm2pgsql/staging-streets.import';
import { buildContext } from './import-context';
import { finishedSteps, rememberExtract } from './import-resume';
import { countryCounts, runStep, type PipelineDeps } from './pipeline.deps';

/** `geo_jobs.params` of an IMPORT_COUNTRY job. */
export interface TerritoryImportParams {
  /** Boundaries only, re-imported even if they already exist. */
  boundariesOnly: boolean;
}

export function territoryImportParams(raw: unknown): TerritoryImportParams {
  const value = (raw ?? {}) as Partial<TerritoryImportParams>;
  return { boundariesOnly: value.boundariesOnly === true };
}

const KEPT = 'Already done by the previous attempt';

/** What a boundaries-only import leaves untouched. */
const FULL_IMPORT_STEPS = [
  'download',
  'staging',
  'localities',
  'streets',
  'places',
];

/**
 * IMPORT_COUNTRY: everything the API serves for a country.
 *
 *   1. administrative boundaries (they give the country its extent);
 *   2. OSM extract of the country (Geofabrik) → osm2pgsql (osm_staging);
 *   3. cities, villages and neighbourhoods, then named streets;
 *   4. places (points of interest);
 *   5. statistics, then a PENDING country becomes READY.
 *
 * With `boundariesOnly`, steps 2 to 4 are skipped. There is no finer choice.
 * After a failure, the next import goes on from the steps that were finished:
 * see `import-resume.ts`.
 */
export async function runTerritoryImport(
  deps: PipelineDeps,
  jobId: string,
): Promise<void> {
  const job = await deps.jobs.findOne(jobId);
  if (!job.countryId) throw new Error('Country import without a country.');
  const countryId = job.countryId;
  const { boundariesOnly } = territoryImportParams(job.params);

  if (!boundariesOnly) {
    // Before the download: a missing tool would waste it.
    await prepareTools(['osmium', 'osm2pgsql'], (message) =>
      deps.logs.log(jobId, message, 'info'),
    );
  }

  // Boundaries first: later steps need the extent and the border.
  let boundariesDeferredToOsm = false;
  await runStep(deps, jobId, 'boundaries', async () => {
    const result = await deps.boundaries.importBoundariesForCountry(countryId, {
      force: boundariesOnly,
      onProgress: (message) => deps.logs.log(jobId, message, 'info'),
    });
    boundariesDeferredToOsm = result.deferredToOsm === true;
    // OpenStreetMap boundaries need the extract, which this job does not load.
    if (boundariesOnly && boundariesDeferredToOsm) {
      throw new Error(
        'No boundaries received from COD-AB or geoBoundaries; nothing was changed. Retry later, or import the whole country to use OpenStreetMap.',
      );
    }
    return result.message;
  });

  let extract: ExtractInfo | null = null;
  if (boundariesOnly) {
    for (const step of FULL_IMPORT_STEPS) {
      await deps.progress.setStep(jobId, step, 'skipped', 'Boundaries only');
    }
  } else {
    extract = await importFromExtract(
      deps,
      jobId,
      countryId,
      boundariesDeferredToOsm,
    );
  }

  await runStep(deps, jobId, 'stats', async () => {
    const counts = await countryCounts(deps.prisma, countryId);
    await deps.progress.mergeStats(jobId, counts);
    // A country is served once it has data; a DISABLED country stays hidden.
    await deps.prisma.country.updateMany({
      where: { id: countryId, status: CountryStatus.PENDING },
      data: { status: CountryStatus.READY },
    });
    await deps.prisma.country.update({
      where: { id: countryId },
      data: {
        lastImportedAt: new Date(),
        ...(extract?.timestamp ? { osmDataTimestamp: extract.timestamp } : {}),
      },
    });
    return `${counts.adminAreas} area(s), ${counts.localities} locality(ies), ${counts.streets} street(s), ${counts.places} place(s)`;
  });
}

/** Steps 2 to 4: everything read from the OSM extract of the country. */
async function importFromExtract(
  deps: PipelineDeps,
  jobId: string,
  countryId: string,
  boundariesDeferredToOsm: boolean,
): Promise<ExtractInfo> {
  const context = await buildContext(deps, jobId, countryId);

  // A holder object, because TypeScript does not track assignments made inside
  // the step callbacks.
  const downloaded: { extract: ExtractInfo | null } = { extract: null };
  await runStep(deps, jobId, 'download', async () => {
    const extract = await ensureExtract(
      context.region,
      (message) => void context.log(message),
    );
    downloaded.extract = extract;
    return extract.downloaded
      ? `Downloaded ${extract.region}`
      : `${extract.region} already up to date`;
  });
  const extract = downloaded.extract!;
  await rememberExtract(deps.prisma, jobId, extract.timestamp);
  // Boundaries taken from OpenStreetMap change what the next steps give.
  const kept = boundariesDeferredToOsm
    ? new Set<string>()
    : await finishedSteps(deps.prisma, jobId, countryId, extract.timestamp);
  const step = async (key: string, body: () => Promise<string | undefined>) => {
    if (!kept.has(key)) return runStep(deps, jobId, key, body);
    await deps.progress.setStep(jobId, key, 'done', KEPT);
  };

  try {
    await step('staging', async () => {
      await loadIntoStaging(deps.prisma, extract.relativePath, (m) =>
        context.log(m),
      );
      if (boundariesDeferredToOsm) {
        const osmBoundaries =
          await deps.boundaries.importOsmBoundariesFromStaging(countryId, {
            onProgress: (message) => deps.logs.log(jobId, message, 'info'),
          });
        await deps.progress.setStep(
          jobId,
          'boundaries',
          'done',
          osmBoundaries.message,
        );
      }
      return `${extract.region} loaded`;
    });
    await step('localities', async () => {
      const outcome = emptyOutcome();
      await importLocalities(deps.prisma, context, outcome);
      return outcome.detail;
    });
    await step('streets', async () => {
      const outcome = emptyOutcome();
      await importStreets(deps.prisma, context, outcome);
      return outcome.detail;
    });
  } finally {
    // Never read at runtime, and rebuilt by the next import.
    await deps.prisma
      .$executeRawUnsafe('DROP SCHEMA IF EXISTS osm_staging CASCADE')
      .catch(() => undefined);
  }

  await runStep(deps, jobId, 'places', async () => {
    const outcome = await deps.placesEngine.run(context);
    await deps.progress.mergeStats(jobId, {
      placesCreated: outcome.created,
      placesUpdated: outcome.updated,
      placesDeleted: outcome.deleted,
      placesFailed: outcome.failed,
    });
    return outcome.detail;
  });

  return extract;
}
