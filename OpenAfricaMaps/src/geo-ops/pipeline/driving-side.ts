import { writeFile } from 'fs/promises';
import type { PrismaService } from '../../prisma/prisma.service';
import {
  dataPath,
  ensureDataArea,
  relativeDataPath,
} from '../../tools/data-dir';
import { africanCountry } from '../catalog/africa-countries';

const FILE = 'left-hand-driving.geojson';

export interface DrivingSide {
  /** Every country drives on the left. */
  allLeft: boolean;
  /**
   * With countries of both sides, where people drive on the left: a path
   * relative to the data directory, for `--location-dependent-data`.
   */
  leftArea: string | null;
}

export async function drivingSideOf(
  prisma: PrismaService,
  codes: string[],
): Promise<DrivingSide> {
  const left = codes.filter((c) => africanCountry(c)?.driveSide === 'left');
  if (left.length === 0) return { allLeft: false, leftArea: null };
  if (left.length === codes.length) return { allLeft: true, leftArea: null };

  // 0.02 degrees more, about 2 km, because official coasts are roughly drawn;
  // never into an installed neighbour that drives on the right.
  const rows = await prisma.$queryRaw<Array<{ geometry: string | null }>>`
    WITH served AS (
      SELECT code = ANY(${left}) AS is_left,
             ST_MakeValid(ST_SimplifyPreserveTopology(boundary, 0.005)) AS shape
        FROM countries c
       WHERE code = ANY(${codes}) AND boundary IS NOT NULL
         AND EXISTS (SELECT 1 FROM countries l
                      WHERE l.code = ANY(${left})
                        AND l.boundary && ST_Expand(c.boundary, 0.1))
    )
    SELECT ST_AsGeoJSON(
             ST_CollectionExtract(
               ST_Difference(
                 ST_Buffer(ST_Union(shape) FILTER (WHERE is_left), 0.02),
                 COALESCE(ST_Union(shape) FILTER (WHERE NOT is_left),
                          ST_GeomFromText('POLYGON EMPTY', 4326))),
               3),
             5) AS geometry
      FROM served`;
  const geometry = rows[0]?.geometry;
  if (!geometry) return { allLeft: false, leftArea: null };

  await ensureDataArea('tmp');
  const feature = {
    type: 'Feature',
    properties: { driving_side: 'left' },
    geometry: JSON.parse(geometry) as unknown,
  };
  await writeFile(
    dataPath('tmp', FILE),
    JSON.stringify({ type: 'FeatureCollection', features: [feature] }),
  );
  return { allLeft: false, leftArea: relativeDataPath('tmp', FILE) };
}
