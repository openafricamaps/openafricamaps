import { mkdir, rm } from 'fs/promises';
import { dataPath, relativeDataPath } from '../../tools/data-dir';
import { prepareTools, runTool } from '../../tools/tool-runner';
import { currentVersion, newVersion } from '../../tools/versioned-dir';
import { africanCountry } from '../catalog/africa-countries';
import {
  enabledProfiles,
  profileRoot,
  type OsrmProfile,
} from '../routing/osrm-datasets';
import { importedExtract, type ImportedExtract } from './imported-extract';
import {
  customizeDatasets,
  datasetBase,
  jobLog,
  linkOrCopy,
  publishDatasets,
} from './osrm-build';
import { runStep, type PipelineDeps } from './pipeline.deps';

/**
 * REBUILD_ROUTING: builds OSRM MLD datasets per enabled profile across all
 * imported countries, and passes
 * `OAM_LEFT_HAND_DRIVING=true` when every imported country drives on the left.
 */
export async function runRoutingRebuild(
  deps: PipelineDeps,
  jobId: string,
): Promise<void> {
  const log = jobLog(deps, jobId);
  const profiles = enabledProfiles();
  const version = newVersion();

  await prepareTools(['osmium', 'osrm-extract'], log);

  const countries = await deps.prisma.country.findMany({
    where: { status: { not: 'DISABLED' }, lastImportedAt: { not: null } },
    select: { code: true },
  });
  const leftHandDriving =
    countries.length > 0 &&
    countries.every((c) => africanCountry(c.code)?.driveSide === 'left');

  let merged: ImportedExtract | null = null;
  try {
    await runStep(deps, jobId, 'merge', async () => {
      merged = await importedExtract(deps, 'routing', (message) =>
        deps.logs.log(jobId, message, 'info'),
      );
      return merged.regions.join(', ');
    });
    const { relativePath } = merged as unknown as ImportedExtract;
    await buildDatasets(deps, jobId, {
      input: relativePath,
      profiles,
      version,
      leftHandDriving,
    });
  } catch (error) {
    // Left behind, an unfinished build would take gigabytes, and count among
    // the newest versions, which pushes a good one out.
    for (const profile of profiles) {
      if ((await currentVersion(profileRoot(profile))) === version) continue;
      await rm(dataPath('osrm', profile, version), {
        recursive: true,
        force: true,
      });
    }
    throw error;
  } finally {
    await (merged as ImportedExtract | null)?.cleanup();
  }
}

async function buildDatasets(
  deps: PipelineDeps,
  jobId: string,
  build: {
    /** Extract path relative to the data directory. */
    input: string;
    profiles: readonly OsrmProfile[];
    version: string;
    leftHandDriving: boolean;
  },
): Promise<void> {
  const { input, profiles, version, leftHandDriving } = build;
  const log = jobLog(deps, jobId);

  await runStep(deps, jobId, 'extract', async () => {
    for (const profile of profiles) {
      await log(`osrm-extract (${profile})…`);
      const pbf = await stageInput(input, profile, version);
      await runTool(
        {
          tool: 'osrm-extract',
          profiles: [profile],
          env: leftHandDriving ? { OAM_LEFT_HAND_DRIVING: 'true' } : undefined,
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
        {
          tool: 'osrm-partition',
          args: ({ data }) => [data(datasetBase(profile, version))],
        },
        (line) => void log(line),
      );
    }
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'customize', async () => {
    await customizeDatasets(profiles, version, log);
    return profiles.join(', ');
  });

  await runStep(deps, jobId, 'switch', async () => {
    await publishDatasets(profiles, version, log);
    return `version ${version}`;
  });
}

async function stageInput(
  input: string,
  profile: OsrmProfile,
  version: string,
): Promise<string> {
  await mkdir(dataPath('osrm', profile, version), { recursive: true });
  const [area, ...rest] = input.split('/');
  const source = dataPath(area as Parameters<typeof dataPath>[0], ...rest);
  const target = dataPath('osrm', profile, version, `${profile}.osm.pbf`);
  await linkOrCopy(source, target);
  return relativeDataPath('osrm', profile, version, `${profile}.osm.pbf`);
}
