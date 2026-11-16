import { copyFile, link, mkdir, rm } from 'fs/promises';
import { dataPath, relativeDataPath } from '../../tools/data-dir';
import { runTool, toolAvailable } from '../../tools/tool-runner';
import {
  newVersion,
  publishVersion,
  pruneVersions,
} from '../../tools/versioned-dir';
import {
  enabledProfiles,
  profileRoot,
  type OsrmProfile,
} from '../routing/osrm-datasets';
import { importedExtract, type ImportedExtract } from './imported-extract';
import { runStep, type PipelineDeps } from './pipeline.deps';

/**
 * REBUILD_ROUTING: one OSRM dataset per enabled profile, covering EVERY
 * imported country, so that a route can cross a border between two
 * installed countries.
 *
 *   1. merge: the extracts of all imported countries;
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

  for (const tool of ['osmium', 'osrm-extract'] as const) {
    if (!(await toolAvailable(tool))) {
      throw new Error(`${tool} is not available (see OAM_TOOLS).`);
    }
  }

  let input: ImportedExtract | null = null;
  await runStep(deps, jobId, 'merge', async () => {
    input = await importedExtract(deps, 'routing', log);
    return input.regions.join(', ');
  });
  const extract = input as unknown as ImportedExtract;

  const base = (profile: OsrmProfile) =>
    relativeDataPath('osrm', profile, version, `${profile}.osrm`);

  await runStep(deps, jobId, 'extract', async () => {
    for (const profile of profiles) {
      await log(`osrm-extract (${profile})…`);
      const pbf = await stageInput(extract.relativePath, profile, version);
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
      await publishVersion(profileRoot(profile), version);
      const pruned = await pruneVersions(profileRoot(profile));
      if (pruned.length > 0) {
        await log(`${profile}: removed old version(s) ${pruned.join(', ')}`);
      }
    }
    await extract.cleanup();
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
  const [area, ...rest] = input.split('/');
  const source = dataPath(area as Parameters<typeof dataPath>[0], ...rest);
  const target = dataPath('osrm', profile, version, `${profile}.osm.pbf`);
  await rm(target, { force: true });
  try {
    await link(source, target);
  } catch {
    await copyFile(source, target);
  }
  return relativeDataPath('osrm', profile, version, `${profile}.osm.pbf`);
}
