import { CountryStatus } from '@prisma/client';
import { ensureExtract, type ExtractInfo } from '../../sync/pbf/extract';
import { toolAvailable } from '../../tools/tool-runner';
import { emptyOutcome } from '../engines/import-engine.types';
import { importLocalities } from '../engines/osm2pgsql/staging-localities.import';
import { loadIntoStaging } from '../engines/osm2pgsql/staging-loader';
import { importStreets } from '../engines/osm2pgsql/staging-streets.import';
import { buildContext } from './import-context';
import { countryCounts, runStep, type PipelineDeps } from './pipeline.deps';

/** `geo_jobs.params` of an IMPORT_COUNTRY job. */
export interface TerritoryImportParams {
  /** Re-import boundaries even if they already exist. */
  forceBoundaries: boolean;
}

export function territoryImportParams(raw: unknown): TerritoryImportParams {
  const value = (raw ?? {}) as Partial<TerritoryImportParams>;
  return { forceBoundaries: value.forceBoundaries === true };
}

/**
 * IMPORT_COUNTRY: everything the API serves for a country, always the whole
 * country.
 *
 *   1. administrative boundaries (they give the country its extent);
 *   2. OSM extract of the country (Geofabrik) → osm2pgsql (osm_staging);
 *   3. cities, villages and neighbourhoods, then named streets;
 *   4. places (points of interest);
 *   5. statistics, then a PENDING country becomes READY.
 *
 * Groups not requested (`job.datasets`) are marked "not requested".
 */
export async function runTerritoryImport(
  deps: PipelineDeps,
  jobId: string,
): Promise<void> {
  const job = await deps.jobs.findOne(jobId);
  if (!job.countryId) throw new Error('Country import without a country.');
  const countryId = job.countryId;
  const params = territoryImportParams(job.params);
  const wants = (prefix: string) =>
    job.datasets.some((key) => key.startsWith(prefix));
  const skip = (step: string) =>
    deps.progress.setStep(jobId, step, 'skipped', 'Not requested');

  // Boundaries first: later steps need the extent and the border.
  let boundariesDeferredToOsm = false;
  if (wants('boundaries.')) {
    await runStep(deps, jobId, 'boundaries', async () => {
      const result = await deps.boundaries.importBoundariesForCountry(
        countryId,
        {
          force: params.forceBoundaries,
          onProgress: (message) => deps.logs.log(jobId, message, 'info'),
        },
      );
      boundariesDeferredToOsm = result.deferredToOsm === true;
      return result.message;
    });
  } else {
    await skip('boundaries');
  }

  const context = await buildContext(deps, jobId, countryId, job.datasets);

  // The extract is needed by localities, streets and places; downloaded once.
  // Filled by the download step; a holder object, because TypeScript does not
  // track assignments made inside the step callbacks.
  const downloaded: { extract: ExtractInfo | null } = { extract: null };
  if (wants('localities.') || wants('places.')) {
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
  } else {
    await skip('download');
  }

  if (wants('localities.')) {
    try {
      await runStep(deps, jobId, 'staging', async () => {
        if (!(await toolAvailable('osm2pgsql'))) {
          throw new Error('osm2pgsql is not available (see OAM_TOOLS).');
        }
        await loadIntoStaging(
          deps.prisma,
          downloaded.extract!.relativePath,
          (m) => context.log(m),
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
        return `${downloaded.extract!.region} loaded`;
      });
      await runStep(deps, jobId, 'localities', async () => {
        const outcome = emptyOutcome();
        await importLocalities(deps.prisma, context, outcome);
        return outcome.detail;
      });
      await runStep(deps, jobId, 'streets', async () => {
        const outcome = emptyOutcome();
        await importStreets(deps.prisma, context, outcome);
        return outcome.detail;
      });
    } finally {
      // Staging tables (planet_osm_*) can exceed 4 GB per country and are never
      // read at runtime; always reclaim disk space once extraction finishes.
      await deps.prisma
        .$executeRawUnsafe('DROP SCHEMA IF EXISTS osm_staging CASCADE')
        .catch(() => undefined);
    }
  } else {
    for (const step of ['staging', 'localities', 'streets']) {
      await skip(step);
    }
  }

  const placeDatasets = context.datasets.filter((d) =>
    d.key.startsWith('places.'),
  );
  if (placeDatasets.length > 0) {
    await runStep(deps, jobId, 'places', async () => {
      const engine = deps.engines.find((e) => e.supports('places.'));
      if (!engine) throw new Error('No engine can import places.');
      if (engine.isAvailable && !(await engine.isAvailable())) {
        throw new Error(`Engine ${engine.name} is not available.`);
      }
      const outcome = await engine.run(context, placeDatasets);
      await deps.progress.mergeStats(jobId, {
        placesCreated: outcome.created,
        placesUpdated: outcome.updated,
        placesDeleted: outcome.deleted,
        placesFailed: outcome.failed,
      });
      return outcome.detail;
    });
  } else {
    await skip('places');
  }

  await runStep(deps, jobId, 'stats', async () => {
    const counts = await countryCounts(deps.prisma, countryId);
    await deps.progress.mergeStats(jobId, counts);
    // A country is served once it has data; a DISABLED country stays hidden.
    await deps.prisma.country.updateMany({
      where: { id: countryId, status: CountryStatus.PENDING },
      data: { status: CountryStatus.READY },
    });
    const finishedExtract = downloaded.extract;
    await deps.prisma.country.update({
      where: { id: countryId },
      data: {
        lastImportedAt: new Date(),
        ...(finishedExtract?.timestamp
          ? { osmDataTimestamp: finishedExtract.timestamp }
          : {}),
      },
    });
    return `${counts.adminAreas} area(s), ${counts.localities} locality(ies), ${counts.streets} street(s), ${counts.places} place(s)`;
  });
}
