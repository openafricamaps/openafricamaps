import { dataPath, relativeDataPath } from '../../tools/data-dir';
import { runTool } from '../../tools/tool-runner';

/**
 * Filters an extract down to the elements matching `filters`
 * (`osmium tags-filter`), then writes them as line-delimited GeoJSON with
 * resolved geometries (`osmium export`).
 *
 * Geometry resolution needs a node-id → coordinates index for the whole file:
 * osmium does it in C++ with a disk index, where JavaScript would need
 * gigabytes of memory for a country.
 *
 * Returns the absolute path of the `.geojsonseq` file.
 */
export async function filterAndExport(params: {
  /** Extract path relative to the data directory. */
  extract: string;
  filters: string[];
  outputName: string;
  onProgress?: (message: string) => void;
}): Promise<string> {
  const filtered = relativeDataPath('extracts', `${params.outputName}.osm.pbf`);
  const exported = `${params.outputName}.geojsonseq`;

  params.onProgress?.('Filtering the extract…');
  await runTool({
    tool: 'osmium',
    args: ({ data }) => [
      'tags-filter',
      data(params.extract),
      ...params.filters,
      '-o',
      data(filtered),
      '--overwrite',
    ],
  });

  params.onProgress?.('Resolving geometries…');
  await runTool({
    tool: 'osmium',
    args: ({ data }) => [
      'export',
      data(filtered),
      '-f',
      'geojsonseq',
      '-u',
      'type_id',
      '-o',
      data(relativeDataPath('extracts', exported)),
      '--overwrite',
    ],
  });

  return dataPath('extracts', exported);
}
