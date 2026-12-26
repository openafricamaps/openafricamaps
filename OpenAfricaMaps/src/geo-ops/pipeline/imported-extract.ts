import { rm } from 'fs/promises';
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
import { runTool } from '../../tools/tool-runner';
import type { PipelineDeps } from './pipeline.deps';

export interface ImportedExtract {
  /** Path relative to the data directory, for tool arguments. */
  relativePath: string;
  regions: string[];
  /** Deletes the merged file, if one was written. */
  cleanup(): Promise<void>;
}

/**
 * One .osm.pbf covering every imported country, the input of the routing and
 * basemap builds: the country's extract when there is one region, an
 * `osmium merge` of all of them otherwise (so routes and maps continue across
 * the borders between installed countries).
 *
 * Regions, not countries: Senegal and The Gambia share one extract.
 */
export async function importedExtract(
  deps: PipelineDeps,
  name: string,
  log: (message: string) => Promise<void>,
): Promise<ImportedExtract> {
  const countries = await deps.prisma.country.findMany({
    where: { status: { not: 'DISABLED' }, lastImportedAt: { not: null } },
    select: { code: true, osmRegion: true },
    orderBy: { code: 'asc' },
  });
  if (countries.length === 0) {
    throw new Error('No imported country: import one first.');
  }

  const regions = [...new Set(countries.map((c) => regionOf(c)))];
  const extracts: ExtractInfo[] = [];
  for (const region of regions) {
    extracts.push(await ensureExtract(region, (m) => void log(m)));
  }
  if (extracts.length === 1) {
    return {
      relativePath: extracts[0].relativePath,
      regions,
      cleanup: () => Promise.resolve(),
    };
  }

  await ensureDataArea('tmp');
  const fileName = `${name}-merged.osm.pbf`;
  const merged = relativeDataPath('tmp', fileName);
  await runTool(
    {
      tool: 'osmium',
      args: ({ data }) => [
        'merge',
        ...extracts.map((e) => data(e.relativePath)),
        '-o',
        data(merged),
        '--overwrite',
      ],
    },
    (line) => void log(line),
  );
  return {
    relativePath: merged,
    regions,
    cleanup: () => rm(dataPath('tmp', fileName), { force: true }),
  };
}
