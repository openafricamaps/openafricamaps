import { access, readdir } from 'fs/promises';
import { join } from 'path';
import {
  BASEMAP_META_FILE,
  configuredProvider,
  readBasemapMeta,
  type BasemapProvider,
} from './basemap-meta';
import { BASEMAP_FILE, dataPath } from './data-dir';
import { currentVersion } from './versioned-dir';

/**
 * The newest finished basemap of each provider. A build writes its label last,
 * so a version without one is not finished.
 */
export async function newestBasemaps(): Promise<
  Partial<Record<BasemapProvider, string>>
> {
  const root = dataPath('tiles');
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const newest: Partial<Record<BasemapProvider, string>> = {};
  const versions = entries.filter((entry) => entry.isDirectory());
  for (const { name } of versions.sort((a, b) => (a.name < b.name ? 1 : -1))) {
    try {
      await access(join(root, name, BASEMAP_META_FILE));
      await access(join(root, name, BASEMAP_FILE));
      const { provider } = await readBasemapMeta(join(root, name));
      newest[provider] ??= name;
    } catch {
      // Unfinished or damaged: another one may do.
    }
  }
  return newest;
}

/**
 * The version of the basemap to serve: `current`, unless another provider was
 * chosen since. The map then follows the choice as soon as it has a version of
 * it, and stays on screen until then.
 */
export async function basemapInUse(): Promise<string | null> {
  const root = dataPath('tiles');
  const current = await currentVersion(root);
  if (!current) return null;
  try {
    const wanted = configuredProvider();
    const { provider } = await readBasemapMeta(join(root, current));
    if (provider === wanted) return current;
    return (await newestBasemaps())[wanted] ?? current;
  } catch {
    return current;
  }
}
