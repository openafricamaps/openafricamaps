import { copyFile, link, mkdir, rm } from 'fs/promises';
import {
  ensureExtract,
  regionOf,
  type ExtractInfo,
} from '../../sync/pbf/extract';
import {
  dataPath,
  ensureDataArea,
  relativeDataPath,
} from '../../tools/data-dir';
import { runTool, toolAvailable } from '../../tools/tool-runner';
import {
  enabledProfiles,
  newVersion,
  pruneVersions,
  switchVersion,
  type OsrmProfile,
} from '../routing/osrm-datasets';
import { runStep, type PipelineDeps } from './pipeline.deps';

/**
 * REBUILD_ROUTING: one OSRM dataset per enabled profile, covering EVERY
 * imported country, so that a route can cross a border between two
 * installed countries.
 *
 *   1. merge: the extracts of all imported countries (osmium merge);
 *   2. extract, partition, customize (MLD) for each profile, in a new
 *      version directory;
 *   3. switch: `current` points at the new version; old ones are pruned.
 *
 * When one country changes, the whole merge is rebuilt: fine for a few
 * countries. Larger installations will group countries by region.
 */
export async function runRoutingRebuild(
  deps: PipelineDeps,
  jobId: string,
): Promise<void> {
  const log = (message: string) => deps.logs.log(jobId, message, 'info');
  const profiles = enabledProfiles();
  const version = newVersion();

  const countries = await deps.prisma.country.findMany({
    where: { status: { not: 'DISABLED' }, lastImportedAt: { not: null } },
    select: { code: true, osmRegion: true },
    orderBy: { code: 'asc' },
  });
  if (countries.length === 0) {
    throw new Error('No imported country: import one before building routing.');
  }
  for (const tool of ['osmium', 'osrm-extract'] as const) {
    if (!(await toolAvailable(tool))) {
      throw new Error(`${tool} is not available (see OAM_TOOLS).`);
    }
  }

  // Regions, not countries: Senegal and The Gambia share one extract.
  const regions = [...new Set(countries.map((c) => regionOf(c)))];
  let input = '';

  await runStep(deps, jobId, 'merge', async () => {
    const extracts: ExtractInfo[] = [];
    for (const region of regions) {
      extracts.push(await ensureExtract(region, (m) => void log(m)));
    }
    if (extracts.length === 1) {
      input = extracts[0].relativePath;
      return `1 extract (${regions[0]})`;
    }
    await ensureDataArea('tmp');
    input = relativeDataPath('tmp', 'routing-merged.osm.pbf');
    await runTool(
      {
        tool: 'osmium',
        args: ({ data }) => [
          'merge',
          ...extracts.map((e) => data(e.relativePath)),
          '-o',
          data(input),
          '--overwrite',
        ],
      },
      (line) => void log(line),
    );
    return `${extracts.length} extracts merged (${regions.join(', ')})`;
  });

  const base = (profile: OsrmProfile) =>
    relativeDataPath('osrm', profile, version, `${profile}.osrm`);

  await runStep(deps, jobId, 'extract', async () => {
    for (const profile of profiles) {
      await log(`osrm-extract (${profile})…`);
      const pbf = await stageInput(input, profile, version);
      await runTool(
        {
          tool: 'osrm-extract',
          profiles: [profile],
          args: ({ data, profile: lua }) => ['-p', lua(profile), data(pbf)],
        },
        (line) => void log(line),
      );
      await rm(dataPath('osrm', profile, version, `${profile}.osm.pbf`), {
        force: true,
      });
    }
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'partition', async () => {
    for (const profile of profiles) {
      await runTool(
        { tool: 'osrm-partition', args: ({ data }) => [data(base(profile))] },
        (line) => void log(line),
      );
    }
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'customize', async () => {
    for (const profile of profiles) {
      await runTool(
        { tool: 'osrm-customize', args: ({ data }) => [data(base(profile))] },
        (line) => void log(line),
      );
    }
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'switch', async () => {
    for (const profile of profiles) {
      await switchVersion(profile, version);
      const pruned = await pruneVersions(profile);
      if (pruned.length > 0) {
        await log(`${profile}: removed old version(s) ${pruned.join(', ')}`);
      }
    }
    if (regions.length > 1) {
      await rm(dataPath('tmp', 'routing-merged.osm.pbf'), { force: true });
    }
    return `version ${version}`;
  });
}

/**
 * osrm-extract names its output after its input, so each profile gets the
 * input as `<profile>.osm.pbf` in its version directory: a hard link when
 * possible (same filesystem, no copy), a copy otherwise.
 */
async function stageInput(
  input: string,
  profile: OsrmProfile,
  version: string,
): Promise<string> {
  await mkdir(dataPath('osrm', profile, version), { recursive: true });
  const source = dataPath(...splitArea(input));
  const target = dataPath('osrm', profile, version, `${profile}.osm.pbf`);
  await rm(target, { force: true });
  try {
    await link(source, target);
  } catch {
    await copyFile(source, target);
  }
  return relativeDataPath('osrm', profile, version, `${profile}.osm.pbf`);
}

function splitArea(relative: string): Parameters<typeof dataPath> {
  const [area, ...rest] = relative.split('/');
  return [area as Parameters<typeof dataPath>[0], ...rest];
}
