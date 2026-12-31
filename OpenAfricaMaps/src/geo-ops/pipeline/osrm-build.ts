import { chmod, copyFile, link, readdir, rm } from 'fs/promises';
import { join } from 'path';
import { dataPath, relativeDataPath } from '../../tools/data-dir';
import { runTool } from '../../tools/tool-runner';
import { publishVersion, pruneVersions } from '../../tools/versioned-dir';
import { profileRoot, type OsrmProfile } from '../routing/osrm-datasets';
import type { PipelineDeps } from './pipeline.deps';

/** Steps of the routing rebuild. */

type Log = (message: string) => Promise<unknown>;

export function datasetBase(profile: OsrmProfile, version: string): string {
  return relativeDataPath('osrm', profile, version, `${profile}.osrm`);
}

/** Runs `osrm-customize` on every profile. */
export async function customizeDatasets(
  profiles: readonly OsrmProfile[],
  version: string,
  log: Log,
): Promise<void> {
  for (const profile of profiles) {
    await runTool(
      {
        tool: 'osrm-customize',
        args: ({ data }) => [data(datasetBase(profile, version))],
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
