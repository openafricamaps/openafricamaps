import type {
  ImportBounds,
  ImportContext,
} from '../engines/import-engine.types';
import { regionOf } from '../../sync/pbf/extract';
import type { PipelineDeps } from './pipeline.deps';

export async function buildContext(
  deps: PipelineDeps,
  jobId: string,
  countryId: string,
): Promise<ImportContext> {
  const country = await deps.prisma.country.findUniqueOrThrow({
    where: { id: countryId },
    select: { id: true, code: true, osmRegion: true },
  });

  return {
    countryId: country.id,
    countryCode: country.code,
    osmRegion: country.osmRegion,
    region: regionOf(country),
    bounds: await boundsOf(deps, countryId),
    runStartedAt: new Date(),
    log: (message, level) => deps.logs.log(jobId, message, level),
  };
}

/**
 * The extent of the country, which its boundaries give. Without it the import
 * stops: any other extent would read the data of another country.
 */
export async function boundsOf(
  deps: PipelineDeps,
  countryId: string,
): Promise<ImportBounds> {
  const [row] = await deps.prisma.$queryRaw<
    Array<{ west: number; south: number; east: number; north: number }>
  >`
    SELECT ST_XMin(bbox) AS west, ST_YMin(bbox) AS south,
           ST_XMax(bbox) AS east, ST_YMax(bbox) AS north
    FROM countries
    WHERE id = ${countryId} AND bbox IS NOT NULL
    LIMIT 1
  `;
  if (!row) {
    throw new Error('The country has no extent: import its boundaries first.');
  }
  return {
    west: Number(row.west),
    south: Number(row.south),
    east: Number(row.east),
    north: Number(row.north),
  };
}
