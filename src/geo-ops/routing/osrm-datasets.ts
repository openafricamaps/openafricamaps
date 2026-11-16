import { readdir, readFile, rename, rm, writeFile, mkdir } from 'fs/promises';
import { dataPath } from '../../tools/data-dir';

/**
 * OSRM datasets on disk, one directory per profile and per build:
 *
 *   data/osrm/<profile>/<version>/<profile>.osrm.*
 *   data/osrm/<profile>/current          ← the version being served
 *
 * A build never touches the version being served. Switching is a rename of
 * the `current` file, which `docker/osrm/serve.sh` watches to restart
 * osrm-routed on the new files: a few seconds without routing, during which
 * the API answers 503 with Retry-After.
 */

/** Profiles with a Lua file in docker/osrm/. */
export const KNOWN_PROFILES = ['car', 'moto', 'tricycle', 'truck'] as const;
export type OsrmProfile = (typeof KNOWN_PROFILES)[number];

/** Versions kept on disk per profile, the served one included. */
const KEEP_VERSIONS = 2;

/** Profiles to build, from OAM_PROFILES (comma-separated). Default: all. */
export function enabledProfiles(
  raw: string | undefined = process.env.OAM_PROFILES,
): OsrmProfile[] {
  if (!raw?.trim()) return [...KNOWN_PROFILES];
  const wanted = raw
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const unknown = wanted.filter(
    (p) => !(KNOWN_PROFILES as readonly string[]).includes(p),
  );
  if (unknown.length > 0) {
    throw new Error(
      `Unknown routing profile(s) in OAM_PROFILES: ${unknown.join(', ')}. ` +
        `Known: ${KNOWN_PROFILES.join(', ')}.`,
    );
  }
  return wanted as OsrmProfile[];
}

/** Sortable version name: UTC timestamp, e.g. 20261116T021500Z. */
export function newVersion(now = new Date()): string {
  return now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
}

export async function currentVersion(
  profile: OsrmProfile,
): Promise<string | null> {
  try {
    const value = (
      await readFile(dataPath('osrm', profile, 'current'), 'utf8')
    ).trim();
    return value || null;
  } catch {
    return null;
  }
}

/** Points `current` at `version`, atomically (write then rename). */
export async function switchVersion(
  profile: OsrmProfile,
  version: string,
): Promise<void> {
  const dir = dataPath('osrm', profile);
  await mkdir(dir, { recursive: true });
  const temporary = dataPath('osrm', profile, 'current.next');
  await writeFile(temporary, `${version}\n`);
  await rename(temporary, dataPath('osrm', profile, 'current'));
}

/** Deletes old versions, keeping the newest ones and always the served one. */
export async function pruneVersions(profile: OsrmProfile): Promise<string[]> {
  const served = await currentVersion(profile);
  let entries: string[];
  try {
    entries = (
      await readdir(dataPath('osrm', profile), { withFileTypes: true })
    )
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
  } catch {
    return [];
  }
  const removable = versionsToPrune(entries, served, KEEP_VERSIONS);
  for (const version of removable) {
    await rm(dataPath('osrm', profile, version), {
      recursive: true,
      force: true,
    });
  }
  return removable;
}

/** Pure: which versions to delete. Exported for tests. */
export function versionsToPrune(
  versions: string[],
  served: string | null,
  keep: number,
): string[] {
  const newestFirst = [...versions].sort().reverse();
  const kept = new Set(newestFirst.slice(0, keep));
  if (served) kept.add(served);
  return newestFirst.filter((v) => !kept.has(v));
}
