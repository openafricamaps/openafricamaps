import { Prisma } from '@prisma/client';
import type { ImportOutcome } from '../import-engine.types';

/** Une ligne brute de `osm_staging.planet_osm_line`/`planet_osm_polygon`. */
export interface StagingRow {
  osm_id: string;
  geojson: string;
  waterway: string | null;
  natural_: string | null;
  landuse: string | null;
  leisure: string | null;
  boundary: string | null;
  water: string | null;
  name: string | null;
  tags: Record<string, string> | null;
}

/** `osm2pgsql` : way positif, relation (assemblage multipolygone) négatif. */
export function osmIdOf(rawId: string): string {
  const n = Number(rawId);
  return n < 0 ? `relation/${-n}` : `way/${n}`;
}

export function tagsOf(row: StagingRow): Record<string, string> {
  const merged: Record<string, string> = { ...(row.tags ?? {}) };
  if (row.waterway) merged.waterway = row.waterway;
  if (row.natural_) merged.natural = row.natural_;
  if (row.landuse) merged.landuse = row.landuse;
  if (row.leisure) merged.leisure = row.leisure;
  if (row.boundary) merged.boundary = row.boundary;
  if (row.water) merged.water = row.water;
  if (row.name) merged.name = row.name;
  return merged;
}

export const STAGING_COLUMNS = Prisma.sql`
  osm_id::text, ST_AsGeoJSON(way) AS geojson,
  waterway, "natural" AS natural_, landuse, leisure, boundary, water, name,
  hstore_to_json(tags)::jsonb AS tags
`;

/** Compte une écriture d'upsert (`null` = objet écarté). */
export function countWrite(
  outcome: ImportOutcome,
  written: { inserted: boolean } | null,
): void {
  if (!written) {
    outcome.skipped += 1;
    return;
  }
  if (written.inserted) outcome.created += 1;
  else outcome.updated += 1;
}
