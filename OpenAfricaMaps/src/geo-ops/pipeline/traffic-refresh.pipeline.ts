import { copyFile, mkdir, readdir, rm } from 'fs/promises';
import { dataPath } from '../../tools/data-dir';
import { toolAvailable } from '../../tools/tool-runner';
import { currentVersion, newVersion } from '../../tools/versioned-dir';
import {
  enabledProfiles,
  profileRoot,
  type OsrmProfile,
} from '../routing/osrm-datasets';
import {
  customizeDatasets,
  fileExists,
  jobLog,
  linkOrCopy,
  pristineGeometry,
  publishDatasets,
} from './osrm-build';
import { runStep, type PipelineDeps } from './pipeline.deps';

/** Rewritten by `osrm-customize`: never shared with the version in service. */
const CUSTOMIZED_SUFFIXES = [
  '.osrm.cell_metrics',
  '.osrm.datasource_names',
  '.osrm.geometry',
  '.osrm.mldgr',
];

/**
 * REFRESH_TRAFFIC: applies `data/traffic/traffic-overrides.csv` to the datasets in
 * service. The road network does not change, so extraction and partitioning
 * (most of a rebuild) are skipped.
 *
 * The result is a new version, published like any other: `osrm-routed` keeps
 * serving the old files, which must therefore never be written to.
 */
export async function runTrafficRefresh(
  deps: PipelineDeps,
  jobId: string,
): Promise<void> {
  const log = jobLog(deps, jobId);
  if (!(await toolAvailable('osrm-customize'))) {
    throw new Error('osrm-customize is not available (see OAM_TOOLS).');
  }

  const served = await servedVersions(enabledProfiles());
  if (served.size === 0) {
    throw new Error('No routing dataset in service: run `oam routing` first.');
  }
  const profiles = [...served.keys()];
  const version = newVersion();

  try {
    await runStep(deps, jobId, 'prepare', async () => {
      for (const [profile, current] of served) {
        await forkDataset(profile, current, version);
      }
      return profiles.join(', ');
    });
    await runStep(deps, jobId, 'customize', async () => {
      await customizeDatasets(profiles, version, log);
      return profiles.join(', ');
    });
  } catch (error) {
    await Promise.all(
      profiles.map((profile) =>
        rm(dataPath('osrm', profile, version), {
          recursive: true,
          force: true,
        }),
      ),
    );
    throw error;
  }

  await runStep(deps, jobId, 'switch', async () => {
    await publishDatasets(profiles, version, log);
    return `version ${version}`;
  });
}

async function servedVersions(
  profiles: readonly OsrmProfile[],
): Promise<Map<OsrmProfile, string>> {
  const served = new Map<OsrmProfile, string>();
  for (const profile of profiles) {
    const version = await currentVersion(profileRoot(profile));
    if (version) served.set(profile, version);
  }
  return served;
}

/** New version sharing every unchanged file, with a private, speed-free geometry. */
export async function forkDataset(
  profile: OsrmProfile,
  from: string,
  to: string,
): Promise<void> {
  const source = (file: string) => dataPath('osrm', profile, from, file);
  const target = (file: string) => dataPath('osrm', profile, to, file);
  await mkdir(dataPath('osrm', profile, to), { recursive: true });

  const pristine = pristineGeometry(profile);
  const files = await readdir(dataPath('osrm', profile, from));
  for (const file of files) {
    if (file === pristine) continue;
    if (CUSTOMIZED_SUFFIXES.some((suffix) => file.endsWith(suffix))) continue;
    await linkOrCopy(source(file), target(file));
  }

  const geometry = `${profile}.osrm.geometry`;
  const original = (await fileExists(source(pristine)))
    ? source(pristine)
    : source(geometry);
  await linkOrCopy(original, target(pristine));
  await copyFile(original, target(geometry));
}
