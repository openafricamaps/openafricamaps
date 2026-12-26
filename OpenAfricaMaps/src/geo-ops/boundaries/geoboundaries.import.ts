import type { Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { writeAdminAreas } from './admin-areas.import';
import { toMultiPolygon, type AreaRow } from './cod-ab.parser';
import {
  refreshCountryExtent,
  setNationalBoundary,
} from './country-extent.sql';
import type { BoundaryCountry } from './country-rows';
import {
  fetchGeoBoundariesGeoJson,
  type GeoBoundariesFeatureCollection,
} from './geoboundaries.source';

type Log = (msg: string) => Promise<void>;

/** Parses a geoBoundaries GeoJSON FeatureCollection into AreaRow entries. */
export function parseGeoBoundariesRows(
  geojson: GeoBoundariesFeatureCollection | null | undefined,
  level: number,
): AreaRow[] {
  const out: AreaRow[] = [];
  for (const feature of geojson?.features ?? []) {
    const props = feature?.properties ?? {};
    const pcode = String(
      props.shapeID ||
        props.shapeISO ||
        props.shapeName ||
        `${level}-${out.length + 1}`,
    ).trim();
    const name = String(props.shapeName || props.name || '').trim();
    if (!name) continue;
    const multi = toMultiPolygon(feature?.geometry);
    if (!multi) continue;

    out.push({
      level,
      pcode,
      parentPcode: null,
      name,
      altNames: [],
      areaKm2: null,
      validOn: null,
      geojson: JSON.stringify(multi),
    });
  }
  return out;
}

/**
 * Fallback administrative boundaries importer using geoBoundaries (CC-BY-4.0).
 * Imports ADM0 (country polygon) and ADM1..ADM2 when available. Returns null
 * if no sub-national boundaries could be fetched.
 */
export async function importGeoBoundaries(
  client: PoolClient,
  country: BoundaryCountry,
  iso3: string,
  maxLevel: number,
  log: Log,
  logger: Logger,
): Promise<number | null> {
  await log(
    `COD-AB unavailable: trying geoBoundaries fallback for ${country.name} (${iso3})...`,
  );

  const adm0Json = await fetchGeoBoundariesGeoJson(iso3, 0, log);
  if (adm0Json?.features?.length) {
    try {
      const geom0 = toMultiPolygon(adm0Json.features[0]?.geometry);
      if (geom0) {
        await setNationalBoundary(client, country.id, JSON.stringify(geom0));
        await log(`geoBoundaries ADM0 boundary saved for ${country.name}.`);
      }
    } catch (error) {
      logger.warn(
        `geoBoundaries ADM0 parsing error for ${country.name}: ${String(error)}`,
      );
    }
  }

  const targetMax = Math.min(maxLevel, 2);
  const levels: Array<{ level: number; rows: AreaRow[] }> = [];
  for (let level = 1; level <= targetMax; level++) {
    const json = await fetchGeoBoundariesGeoJson(iso3, level, log);
    if (!json) break;
    const rows = parseGeoBoundariesRows(json, level);
    if (rows.length === 0) break;
    levels.push({ level, rows });
  }

  if (levels.length === 0) return null;

  const count = await writeAdminAreas(client, country, levels, 'geoBoundaries');
  await refreshCountryExtent(client, country.id);
  await client.query(
    `UPDATE countries SET "boundarySource" = 'geoBoundaries' WHERE id = $1`,
    [country.id],
  );
  await log(
    `geoBoundaries success: ${count} administrative area(s) saved (${levels.map((l) => `ADM${l.level}: ${l.rows.length}`).join(', ')}).`,
  );
  return count;
}
