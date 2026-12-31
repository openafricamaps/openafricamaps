import { mkdir, readdir, readFile, rename, rm, writeFile } from 'fs/promises';
import { join } from 'path';

/**
 * A directory holding successive builds of one dataset:
 *
 *   <root>/<version>/…     one directory per build
 *   <root>/current         the version in service (one line)
 *
 * A build is written next to the version in service, never over it, and
 * published by rewriting `current` (write then rename: atomic). Readers
 * (OSRM servers, the tile service) watch `current` and switch on their own.
 */

/** Sortable version name: UTC timestamp, e.g. 20261116T021509Z. */
export function newVersion(now = new Date()): string {
  return now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
}

export async function currentVersion(root: string): Promise<string | null> {
  try {
    const value = (await readFile(join(root, 'current'), 'utf8')).trim();
    return value || null;
  } catch {
    return null;
  }
}

/** Points `current` at `version`, atomically. */
export async function publishVersion(
  root: string,
  version: string,
): Promise<void> {
  await mkdir(root, { recursive: true });
  const temporary = join(root, 'current.next');
  await writeFile(temporary, `${version}\n`);
  await rename(temporary, join(root, 'current'));
}

/**
 * Deletes old builds, keeping the newest `keep` ones, the one in service and
 * those in `needed`.
 */
export async function pruneVersions(
  root: string,
  keep = 2,
  needed: string[] = [],
): Promise<string[]> {
  const served = await currentVersion(root);
  let versions: string[];
  try {
    versions = (await readdir(root, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
  const removable = versionsToPrune(versions, served, keep).filter(
    (version) => !needed.includes(version),
  );
  for (const version of removable) {
    await rm(join(root, version), { recursive: true, force: true });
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
