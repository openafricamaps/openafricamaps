import type { PoolClient } from 'pg';
import { writeAdminAreas } from './admin-areas.import';
import type { AreaRow } from './cod-ab.parser';
import {
  refreshCountryExtent,
  setNationalBoundary,
} from './country-extent.sql';
import type { BoundaryCountry } from './country-rows';

type Log = (msg: string) => Promise<void>;

/** Maps OSM `admin_level` to OAM ADM1..ADM3 hierarchy levels. */
const OSM_LEVEL_MAP: Array<{ osmLevel: string; level: number }> = [
  { osmLevel: '4', level: 1 },
  { osmLevel: '6', level: 2 },
  { osmLevel: '8', level: 3 },
];

/**
 * Last-resort administrative boundary extraction directly from the already
 * loaded `osm_staging.planet_osm_polygon` table.
 */
export async function importOsmBoundaries(
  client: PoolClient,
  country: BoundaryCountry,
  maxLevel: number,
  log: Log,
): Promise<number> {
  await log(
    `Importing administrative boundaries from OpenStreetMap staging for ${country.name} (${country.code})...`,
  );

  // ADM0 national boundary from OSM (admin_level=2 matching country ISO/name).
  const adm0Res = await client.query<{ geojson: string }>(
    `SELECT ST_AsGeoJSON(ST_Multi(ST_MakeValid(ST_Union(way)))) AS geojson
       FROM osm_staging.planet_osm_polygon
      WHERE boundary = 'administrative'
        AND admin_level = '2'
        AND (
          upper(coalesce(tags -> 'ISO3166-1:alpha2', tags -> 'ISO3166-1', '')) = $1
          OR lower(coalesce(name, '')) = lower($2)
          OR lower(coalesce(tags -> 'name:en', '')) = lower($2)
        )`,
    [country.code.toUpperCase(), country.name],
  );
  const adm0GeoJson = adm0Res.rows[0]?.geojson;
  if (adm0GeoJson) {
    await setNationalBoundary(client, country.id, adm0GeoJson);
  }

  const levels: Array<{ level: number; rows: AreaRow[] }> = [];
  for (const mapping of OSM_LEVEL_MAP) {
    if (mapping.level > maxLevel) continue;
    const { rows } = await client.query<{
      osm_id: string;
      name: string;
      geojson: string;
    }>(
      `SELECT osm_id::text AS osm_id,
              btrim(coalesce(tags -> 'name:en', tags -> 'name:fr', name, '')) AS name,
              ST_AsGeoJSON(ST_Multi(ST_MakeValid(way))) AS geojson
         FROM osm_staging.planet_osm_polygon p
        WHERE p.boundary = 'administrative'
          AND p.admin_level = $1
          AND btrim(coalesce(tags -> 'name:en', tags -> 'name:fr', name, '')) <> ''
          AND (
            NOT EXISTS (SELECT 1 FROM countries c WHERE c.id = $2 AND c.boundary IS NOT NULL)
            OR ST_Intersects(
                 ST_PointOnSurface(p.way),
                 (SELECT c.boundary FROM countries c WHERE c.id = $2)
               )
          )`,
      [mapping.osmLevel, country.id],
    );

    const parsed: AreaRow[] = rows.map((r) => ({
      level: mapping.level,
      pcode: `osm:${r.osm_id}`,
      parentPcode: null,
      name: r.name,
      altNames: [],
      areaKm2: null,
      validOn: null,
      geojson: r.geojson,
    }));
    if (parsed.length > 0) levels.push({ level: mapping.level, rows: parsed });
  }

  if (levels.length === 0) {
    await refreshCountryExtent(client, country.id);
    await log(
      `No sub-national OSM boundaries found for ${country.name}; extent refreshed from ADM0.`,
    );
    return 0;
  }

  const count = await writeAdminAreas(client, country, levels, 'OSM');
  await refreshCountryExtent(client, country.id);
  await client.query(
    `UPDATE countries SET "boundarySource" = 'OSM' WHERE id = $1`,
    [country.id],
  );
  await log(`OSM boundaries saved: ${count} administrative area(s).`);
  return count;
}
