import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { BoundingBox, LatLng } from '../coordinates';
import type { AttributionEntry } from '../interceptors/envelope.interceptor';
import { DEFAULT_ATTRIBUTION } from '../interceptors/envelope.interceptor';
import { decodeCursor, encodeCursor } from '../pagination';
import type { GeoJsonMultiPolygon } from '../serializers/locality.serializer';
import { pointGeom } from './reverse-geocode.sql';

/** Beyond it, a GPS fix no longer designates this building. */
export const BUILDING_SEARCH_METERS = 25;
/** The same distance in degrees, large enough at every African latitude. */
const SEARCH_DEGREES = 0.0003;

export interface PublicBuilding {
  id: string;
  source: 'GOOGLE' | 'OVERTURE';
  location: LatLng;
  areaSquareMeters: number;
  /** 0 to 1; null when the source does not publish it. */
  confidence: number | null;
  locality: { id: string; name: string } | null;
  /** GeoJSON, hence [longitude, latitude]. */
  geometry: GeoJsonMultiPolygon;
}

interface BuildingRow {
  id: string;
  source: PublicBuilding['source'];
  latitude: number;
  longitude: number;
  area: number;
  confidence: number | null;
  locality_id: string | null;
  locality_name: string | null;
  geometry: GeoJsonMultiPolygon;
}

const COLUMNS = Prisma.sql`
  b.id, b.source,
  round(ST_Y(b.centroid::geometry)::numeric, 7)::float8 AS latitude,
  round(ST_X(b.centroid::geometry)::numeric, 7)::float8 AS longitude,
  b."areaM2" AS area, b.confidence,
  l.id AS locality_id, l.name AS locality_name,
  ST_AsGeoJSON(b.geom, 7)::json AS geometry`;

const TABLES = Prisma.sql`
  buildings b
  JOIN countries co ON co.id = b."countryId" AND co.status = 'READY'
  LEFT JOIN localities l ON l.id = b."localityId"`;

/** The building at a point, or the nearest one within GPS error. */
export async function buildingAt(
  prisma: PrismaService,
  point: LatLng,
): Promise<(PublicBuilding & { distanceMeters: number }) | null> {
  const geom = pointGeom(point);
  const [row] = await prisma.$queryRaw<
    Array<BuildingRow & { distance: number }>
  >`
    SELECT ${COLUMNS}, ST_Distance(b.geom::geography, ${geom}::geography) AS distance
      FROM ${TABLES}
     WHERE b.geom && ST_Expand(${geom}, ${SEARCH_DEGREES})
       AND ST_DWithin(b.geom::geography, ${geom}::geography, ${BUILDING_SEARCH_METERS})
     ORDER BY distance, b."areaM2", b.id
     LIMIT 1
  `;
  return row
    ? { ...toBuilding(row), distanceMeters: Math.round(row.distance) }
    : null;
}

/** Buildings touching a box, in a stable order. */
export async function buildingsInBox(
  prisma: PrismaService,
  bbox: BoundingBox,
  page: { limit: number; cursor?: string },
): Promise<{ buildings: PublicBuilding[]; nextCursor: string | null }> {
  const box = Prisma.sql`ST_MakeEnvelope(${bbox.west}, ${bbox.south}, ${bbox.east}, ${bbox.north}, 4326)`;
  const rows = await prisma.$queryRaw<BuildingRow[]>`
    SELECT ${COLUMNS}
      FROM ${TABLES}
     WHERE b.geom && ${box}
       AND ST_Intersects(b.geom, ${box})
       ${page.cursor ? Prisma.sql`AND b.id > ${decodeCursor(page.cursor).id}` : Prisma.empty}
     ORDER BY b.id
     LIMIT ${page.limit + 1}
  `;
  const buildings = rows.slice(0, page.limit).map(toBuilding);
  return {
    buildings,
    nextCursor:
      rows.length > page.limit
        ? encodeCursor({ id: buildings[buildings.length - 1].id })
        : null,
  };
}

const SOURCE_ATTRIBUTION: Record<PublicBuilding['source'], AttributionEntry> = {
  GOOGLE: {
    source: 'Google Open Buildings',
    license: 'CC-BY-4.0',
    url: 'https://sites.research.google/gr/open-buildings/',
  },
  OVERTURE: {
    source: 'Overture Maps Foundation — Buildings',
    license: 'ODbL-1.0',
    url: 'https://docs.overturemaps.org/attribution/',
  },
};

/** Both licences require naming the source of the footprints served. */
export function buildingAttribution(
  buildings: Array<Pick<PublicBuilding, 'source'>>,
): AttributionEntry[] {
  const sources = new Set(buildings.map((building) => building.source));
  return [
    ...DEFAULT_ATTRIBUTION,
    ...[...sources].map((source) => SOURCE_ATTRIBUTION[source]),
  ];
}

function toBuilding(row: BuildingRow): PublicBuilding {
  return {
    id: row.id,
    source: row.source,
    location: { latitude: row.latitude, longitude: row.longitude },
    areaSquareMeters: Math.round(row.area * 10) / 10,
    confidence: row.confidence,
    locality:
      row.locality_id && row.locality_name
        ? { id: row.locality_id, name: row.locality_name }
        : null,
    geometry: row.geometry,
  };
}
