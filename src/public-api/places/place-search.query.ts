import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { decodeCursor } from '../pagination';
import {
  countryFilter,
  areaFilter,
  localityFilter,
  categoryFilter,
  textFilter,
  bboxFilter,
} from './place-filters.sql';
import { hydratePlacePage } from './place-hydrate';
import {
  DEFAULT_RADIUS_METERS,
  MAX_RADIUS_METERS,
  type AlongRoutePlaceQuery,
  type PlacePage,
  type PlaceQuery,
} from './place-query.types';

/**
 * Recherche par proximité — triée par distance croissante.
 *
 * Pagination par curseur sur (distance, id) : contrairement à OFFSET, le coût
 * ne croît pas avec le numéro de page, et aucun `COUNT(*) OVER()` n'est
 * calculé à chaque appel.
 */
export async function listPlacesByProximity(
  prisma: PrismaService,
  query: PlaceQuery,
): Promise<PlacePage> {
  const near = query.near!;
  const radius = Math.min(
    query.radiusMeters ?? DEFAULT_RADIUS_METERS,
    MAX_RADIUS_METERS,
  );

  const after = query.cursor ? decodeCursor(query.cursor) : null;
  const afterDistance =
    after && typeof after.sort === 'number' ? after.sort : null;

  const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${near.longitude}, ${near.latitude}), 4326)::geography`;

  const rows = await prisma.$queryRaw<Array<{ id: string; distance: number }>>`
    SELECT p.id,
           ST_Distance(p.location, ${point}) AS distance
    FROM places p
    LEFT JOIN categories c ON c.id = p."categoryId"
    WHERE TRUE
      AND ST_DWithin(p.location, ${point}, ${radius})
      ${countryFilter(query)}
      ${areaFilter(query)}
      ${localityFilter(query)}
      ${categoryFilter(query)}
      ${textFilter(query)}
      ${
        afterDistance !== null
          ? Prisma.sql`AND (ST_Distance(p.location, ${point}) > ${afterDistance}
                        OR (ST_Distance(p.location, ${point}) = ${afterDistance} AND p.id > ${after!.id}))`
          : Prisma.empty
      }
    ORDER BY distance ASC, p.id ASC
    LIMIT ${query.limit + 1}
  `;

  return hydratePlacePage(
    prisma,
    rows,
    query.limit,
    (row) => row.distance ?? undefined,
  );
}

/** Recherche sans point de référence : filtres, emprise, texte. */
export async function listPlacesByFilters(
  prisma: PrismaService,
  query: PlaceQuery,
): Promise<PlacePage> {
  const after = query.cursor ? decodeCursor(query.cursor) : null;

  const rows = await prisma.$queryRaw<Array<{ id: string; distance: null }>>`
    SELECT p.id, NULL::float8 AS distance
    FROM places p
    LEFT JOIN categories c ON c.id = p."categoryId"
    WHERE TRUE
      ${countryFilter(query)}
      ${areaFilter(query)}
      ${localityFilter(query)}
      ${categoryFilter(query)}
      ${textFilter(query)}
      ${bboxFilter(query)}
      ${after ? Prisma.sql`AND p.id > ${after.id}` : Prisma.empty}
    ORDER BY p.id ASC
    LIMIT ${query.limit + 1}
  `;

  return hydratePlacePage(prisma, rows, query.limit, () => undefined);
}

/** Places within `bufferMeters` of a GeoJSON LineString route, ordered by route distance. */
export async function listPlacesAlongRoute(
  prisma: PrismaService,
  query: AlongRoutePlaceQuery,
): Promise<PlacePage> {
  const lineGeoJson = JSON.stringify({
    type: 'LineString',
    coordinates: query.coordinates,
  });

  const rows = await prisma.$queryRaw<Array<{ id: string; distance: number }>>`
    WITH route AS (
      SELECT ST_SetSRID(ST_GeomFromGeoJSON(${lineGeoJson}), 4326)::geography AS geog
    )
    SELECT p.id,
           ST_Distance(p.location, route.geog) AS distance
      FROM places p
      CROSS JOIN route
      JOIN countries co ON co.id = p."countryId" AND co.status = 'READY'
      LEFT JOIN categories c ON c.id = p."categoryId"
     WHERE ST_DWithin(p.location, route.geog, ${query.bufferMeters})
       ${categoryFilter({ categorySlug: query.categorySlug, limit: query.limit })}
       ${textFilter({ query: query.query, limit: query.limit })}
     ORDER BY distance ASC, p.id ASC
     LIMIT ${query.limit + 1}
  `;

  return hydratePlacePage(
    prisma,
    rows,
    query.limit,
    (row) => row.distance ?? undefined,
  );
}
