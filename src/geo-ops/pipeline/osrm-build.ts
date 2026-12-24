import { access, chmod, copyFile, link, readdir, rm, stat } from 'fs/promises';
import { join } from 'path';
import { dataPath, relativeDataPath } from '../../tools/data-dir';
import { runTool } from '../../tools/tool-runner';
import { publishVersion, pruneVersions } from '../../tools/versioned-dir';
import { profileRoot, type OsrmProfile } from '../routing/osrm-datasets';
import type { PipelineDeps } from './pipeline.deps';

/** Steps shared by the full routing rebuild and the traffic refresh. */

const TRAFFIC_FILE = 'traffic-overrides.csv';

type Log = (message: string) => Promise<unknown>;

export function datasetBase(profile: OsrmProfile, version: string): string {
  return relativeDataPath('osrm', profile, version, `${profile}.osrm`);
}

/**
 * `osrm-customize` writes segment speeds INTO `.geometry` and never takes them
 * out: customizing the same file again would keep speeds the operator removed.
 * This untouched copy, stored next to it, is what a refresh starts from.
 */
export function pristineGeometry(profile: OsrmProfile): string {
  return `${profile}.osrm.geometry.pristine`;
}

/** Runs `osrm-customize` on every profile, with the operator's segment speeds if any. */
export async function customizeDatasets(
  profiles: readonly OsrmProfile[],
  version: string,
  log: Log,
): Promise<void> {
  const withSpeeds = await hasTrafficSpeeds();
  for (const profile of profiles) {
    if (withSpeeds) {
      const pristine = dataPath(
        'osrm',
        profile,
        version,
        pristineGeometry(profile),
      );
      if (!(await fileExists(pristine))) {
        await copyFile(
          dataPath('osrm', profile, version, `${profile}.osrm.geometry`),
          pristine,
        );
      }
    }
    await runTool(
      {
        tool: 'osrm-customize',
        args: ({ data }) => [
          data(datasetBase(profile, version)),
          ...(withSpeeds
            ? [
                '--segment-speed-file',
                data(relativeDataPath('osrm', TRAFFIC_FILE)),
              ]
            : []),
        ],
      },
      (line) => void log(line),
    );
  }
}

/** Puts a finished version in service and deletes the oldest ones. */
export async function publishDatasets(
  profiles: readonly OsrmProfile[],
  version: string,
  log: Log,
): Promise<void> {
  for (const profile of profiles) {
    const root = profileRoot(profile);
    await makeReadable(dataPath('osrm', profile, version));
    await publishVersion(root, version);
    const pruned = await pruneVersions(root);
    if (pruned.length > 0) {
      await log(`${profile}: removed old version(s) ${pruned.join(', ')}`);
    }
  }
}

export function jobLog(deps: PipelineDeps, jobId: string): Log {
  return (message) => deps.logs.log(jobId, message, 'info');
}

/** Hard link when the file system allows it (no copy, no disk), else a copy. */
export async function linkOrCopy(
  source: string,
  target: string,
): Promise<void> {
  await rm(target, { force: true });
  try {
    await link(source, target);
  } catch {
    await copyFile(source, target);
  }
}

export async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** An empty file means the operator removed every override. */
async function hasTrafficSpeeds(): Promise<boolean> {
  try {
    return (await stat(dataPath('osrm', TRAFFIC_FILE))).size > 0;
  } catch {
    return false;
  }
}

/**
 * `osrm-extract` creates some artefacts (notably `*.osrm.fileIndex`) with mode
 * `0700`. Ensure every generated file is world-readable (`0644`) so `osrm-routed`
 * can `mmap` them even under restricted capabilities or a different UID.
 */
async function makeReadable(dir: string): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        chmod(join(dir, entry.name), 0o644).catch(() => undefined),
      ),
  );
}
