import { access, mkdir, rm } from 'fs/promises';
import { BASEMAP_FILE, dataPath, relativeDataPath } from '../../tools/data-dir';
import {
  configuredProvider,
  metaFor,
  readBasemapMeta,
  writeBasemapMeta,
  type BasemapMeta,
  type BasemapProvider,
} from '../../tools/basemap-meta';
import { basemapInUse, newestBasemaps } from '../../tools/basemap-in-use';
import { prepareTools, runTool } from '../../tools/tool-runner';
import {
  newVersion,
  publishVersion,
  pruneVersions,
} from '../../tools/versioned-dir';
import { importedExtract, type ImportedExtract } from './imported-extract';
import { runStep, type PipelineDeps } from './pipeline.deps';
import {
  extractProtomaps,
  planProtomapsExtract,
  samePlan,
  type ProtomapsPlan,
} from './protomaps-extract';

/**
 * BUILD_TILES: the basemap of every imported country, as one PMTiles file.
 *
 *   data/tiles/<version>/basemap.pmtiles
 *   data/tiles/<version>/meta.json      provider and schema (see basemap-meta)
 *   data/tiles/current
 *
 * Two providers, chosen by OAM_BASEMAP_PROVIDER:
 *
 * - `oam`: Planetiler turns the merged extract of the imported
 *   countries into tiles in the OpenMapTiles schema. Planetiler also needs
 *   water polygons, Natural Earth and lake centerlines; `--download` fetches
 *   the parts it needs into data/sources (about 40 MB for Mali).
 * - `protomaps` (default): the rectangle covering the imported countries is cut out of
 *   the world file Protomaps publishes every day (see protomaps-extract).
 *
 * The map never disappears: when the Protomaps cut fails, the basemap in
 * service is kept; when there is none yet, our own is built instead.
 *
 * The API switches on its own, and follows a change of provider at once when
 * it has a version of the new one (see basemap-in-use).
 */
export async function runTilesBuild(
  deps: PipelineDeps,
  jobId: string,
): Promise<void> {
  const log = (message: string, level: 'info' | 'warn' = 'info') =>
    deps.logs.log(jobId, message, level);
  const provider = configuredProvider();
  const served = await servedBasemap();

  await buildWithFallback({
    provider,
    servedVersion: served?.version ?? null,
    protomaps: () => buildProtomaps(deps, jobId, served?.meta ?? null, log),
    oam: async () => {
      if (provider === 'oam') {
        await runStep(deps, jobId, 'source', () =>
          Promise.resolve('OpenAfricaMaps: Planetiler, OpenMapTiles schema'),
        );
      }
      await buildOam(deps, jobId, log);
    },
    onFallback: async (reason) => {
      const detail = `Protomaps unavailable (${reason}): building the OpenAfricaMaps basemap instead`;
      await log(detail, 'warn');
      await deps.progress.setStep(jobId, 'source', 'done', detail);
    },
  });
}

export interface FallbackPlan {
  provider: BasemapProvider;
  /** Version in service, or null when no basemap exists yet. */
  servedVersion: string | null;
  protomaps(): Promise<void>;
  oam(): Promise<void>;
  onFallback(reason: string): Promise<void>;
}

/**
 * Which builder runs, and what a Protomaps failure means. Exported for tests.
 *
 * - provider `oam`: our build, nothing else.
 * - provider `protomaps` fails, a basemap is in service: it is kept, and the
 *   job fails so the operator sees why.
 * - provider `protomaps` fails, no basemap yet: our own is built, and its
 *   styles become the ones the API offers.
 */
export async function buildWithFallback(plan: FallbackPlan): Promise<void> {
  if (plan.provider === 'oam') return plan.oam();
  try {
    await plan.protomaps();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    if (plan.servedVersion) {
      throw new Error(
        `Protomaps basemap not updated; basemap ${plan.servedVersion} stays in service. ${reason}`,
        { cause: error },
      );
    }
    await plan.onFallback(reason);
    await plan.oam();
  }
}

async function buildProtomaps(
  deps: PipelineDeps,
  jobId: string,
  served: BasemapMeta | null,
  log: (message: string) => Promise<void>,
): Promise<void> {
  let plan: ProtomapsPlan | null = null;
  await runStep(deps, jobId, 'source', async () => {
    plan = await planProtomapsExtract(deps.prisma);
    return `Protomaps ${plan.build.key} (schema ${plan.build.version}), bbox ${plan.bbox.join(', ')}`;
  });
  const chosen = plan as unknown as ProtomapsPlan;

  if (samePlan(chosen, served)) {
    await log(`Basemap already cut from ${chosen.build.key}: nothing to do.`);
    for (const step of ['merge', 'generate', 'switch']) {
      await deps.progress.setStep(jobId, step, 'skipped', 'already up to date');
    }
    return;
  }
  await deps.progress.setStep(
    jobId,
    'merge',
    'skipped',
    'not needed: tiles are cut from the Protomaps world file',
  );

  const version = newVersion();
  await runStep(deps, jobId, 'generate', async () => {
    await prepareTools(['pmtiles'], log);
    await inNewVersion(version, async () => {
      await log(`Cutting ${chosen.url}, zoom 0 to 15.`);
      await extractProtomaps(
        chosen,
        relativeDataPath('tiles', version, BASEMAP_FILE),
        (line) => void log(line),
      );
      await writeBasemapMeta(
        dataPath('tiles', version),
        metaFor('protomaps', {
          source: { build: chosen.build.key, version: chosen.build.version },
          bbox: chosen.bbox,
        }),
      );
    });
    return `version ${version}`;
  });

  await switchTo(deps, jobId, version, log);
}

async function buildOam(
  deps: PipelineDeps,
  jobId: string,
  log: (message: string) => Promise<void>,
): Promise<void> {
  await prepareTools(['osmium', 'planetiler'], log);

  let input: ImportedExtract | null = null;
  await runStep(deps, jobId, 'merge', async () => {
    input = await importedExtract(deps, 'tiles', log);
    return input.regions.join(', ');
  });
  const extract = input as unknown as ImportedExtract;

  const version = newVersion();
  const output = relativeDataPath('tiles', version, BASEMAP_FILE);
  const build = async () => {
    await mkdir(dataPath('sources'), { recursive: true });
    await inNewVersion(version, async () => {
      await runTool(
        {
          tool: 'planetiler',
          args: (ctx) => [
            `--osm_path=${ctx.data(extract.relativePath)}`,
            `--output=${ctx.data(output)}`,
            '--download',
            `--download_dir=${ctx.data('sources')}`,
            `--tmpdir=${ctx.data(relativeDataPath('tmp', `planetiler-${version}`))}`,
            '--force',
          ],
        },
        (line) => void log(line),
      );
      await writeBasemapMeta(dataPath('tiles', version), metaFor('oam'));
    });
    return output;
  };
  try {
    await runStep(deps, jobId, 'generate', build);
  } finally {
    // Several gigabytes, also when the build failed.
    await rm(dataPath('tmp', `planetiler-${version}`), {
      recursive: true,
      force: true,
    });
    await extract.cleanup();
  }

  await switchTo(deps, jobId, version, log);
}

/** Publishes `version` (atomic) and removes old builds. */
async function switchTo(
  deps: PipelineDeps,
  jobId: string,
  version: string,
  log: (message: string) => Promise<void>,
): Promise<void> {
  await runStep(deps, jobId, 'switch', async () => {
    await publishVersion(dataPath('tiles'), version);
    // One of each provider, to go from one to the other without a build.
    const pruned = await pruneVersions(
      dataPath('tiles'),
      2,
      Object.values(await newestBasemaps()),
    );
    if (pruned.length > 0) {
      await log(`Removed old basemap(s) ${pruned.join(', ')}`);
    }
    return `version ${version}`;
  });
}

/**
 * Writes a build into data/tiles/<version>. A failed build is deleted: left
 * behind, it would count among the newest versions and push a good one out.
 */
async function inNewVersion(
  version: string,
  body: () => Promise<void>,
): Promise<void> {
  await mkdir(dataPath('tiles', version), { recursive: true });
  try {
    await body();
  } catch (error) {
    await rm(dataPath('tiles', version), { recursive: true, force: true });
    throw error;
  }
}

/** The basemap in service and its label, or null when there is none. */
async function servedBasemap(): Promise<{
  version: string;
  meta: BasemapMeta | null;
} | null> {
  const version = await basemapInUse();
  if (!version) return null;
  try {
    await access(dataPath('tiles', version, BASEMAP_FILE));
  } catch {
    return null;
  }
  // An unreadable label only means the next build cannot be skipped.
  const meta = await readBasemapMeta(dataPath('tiles', version)).catch(
    () => null,
  );
  return { version, meta };
}
