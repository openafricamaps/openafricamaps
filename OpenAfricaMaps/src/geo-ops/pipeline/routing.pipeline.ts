import { mkdir, rm, stat } from 'fs/promises';
import { dataPath, relativeDataPath } from '../../tools/data-dir';
import { prepareTools, runTool } from '../../tools/tool-runner';
import { currentVersion, newVersion } from '../../tools/versioned-dir';
import {
  enabledProfiles,
  profileRoot,
  type OsrmProfile,
} from '../routing/osrm-datasets';
import { drivingSideOf, type DrivingSide } from './driving-side';
import { importedExtract, type ImportedExtract } from './imported-extract';
import {
  customizeDatasets,
  datasetBase,
  jobLog,
  linkOrCopy,
  publishDatasets,
} from './osrm-build';
import { runStep, type PipelineDeps } from './pipeline.deps';
import { memoryWarning } from './routing-memory';

/**
 * REBUILD_ROUTING: builds OSRM MLD datasets per enabled profile across all
 * imported countries. Each country keeps its side of the road.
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
  const drivingSide = await drivingSideOf(
    deps.prisma,
    countries.map((c) => c.code),
  );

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
      drivingSide,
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
    drivingSide: DrivingSide;
  },
): Promise<void> {
  const { input, profiles, version, drivingSide } = build;
  const { allLeft, leftArea } = drivingSide;
  const log = jobLog(deps, jobId);

  await runStep(deps, jobId, 'extract', async () => {
    const warning = memoryWarning((await stat(absolute(input))).size);
    if (warning) await deps.logs.log(jobId, warning, 'warn');
    for (const profile of profiles) {
      await log(`osrm-extract (${profile})…`);
      const pbf = await stageInput(input, profile, version);
      await runTool(
        {
          tool: 'osrm-extract',
          profiles: [profile],
          env: allLeft ? { OAM_LEFT_HAND_DRIVING: 'true' } : undefined,
          args: ({ data, profile: lua }) => [
            '-p',
            lua(profile),
            ...(leftArea ? ['--location-dependent-data', data(leftArea)] : []),
            data(pbf),
          ],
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
  const target = dataPath('osrm', profile, version, `${profile}.osm.pbf`);
  await linkOrCopy(absolute(input), target);
  return relativeDataPath('osrm', profile, version, `${profile}.osm.pbf`);
}

function absolute(relativePath: string): string {
  const [area, ...rest] = relativePath.split('/');
  return dataPath(area as Parameters<typeof dataPath>[0], ...rest);
}
