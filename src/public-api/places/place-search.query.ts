import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { decodeCursor, invalidCursor } from '../pagination';
import {
  countryFilter,
  areaFilter,
  localityFilter,
  categoryFilter,
  textFilter,
  textRelevance,
  bboxFilter,
} from './place-filters.sql';
import { hydratePlacePage, type RankedPlaceRow } from './place-hydrate';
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

  const rows = await prisma.$queryRaw<RankedPlaceRow[]>`
    SELECT p.id,
           ST_Distance(p.location, ${point}) AS sort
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
    ORDER BY sort ASC, p.id ASC
    LIMIT ${query.limit + 1}
  `;

  return hydratePlacePage(
    prisma,
    rows,
    query.limit,
    (row) => row.sort ?? undefined,
  );
}

/**
 * Recherche sans point de référence : filtres, emprise, texte.
 *
 * Avec un texte, les noms les plus proches d'abord ; sinon, tri stable par
 * identifiant. Le curseur porte la valeur de tri : sans elle, la page suivante
 * sauterait ou répéterait des lieux.
 */
export async function listPlacesByFilters(
  prisma: PrismaService,
  query: PlaceQuery,
): Promise<PlacePage> {
  const after = query.cursor ? decodeCursor(query.cursor) : null;
  const relevance = textRelevance(query);
  if (after && relevance && typeof after.sort !== 'number') {
    throw invalidCursor();
  }

  const resume = !after
    ? Prisma.empty
    : relevance
      ? Prisma.sql`AND (${relevance} < ${after.sort}
                        OR (${relevance} = ${after.sort} AND p.id > ${after.id}))`
      : Prisma.sql`AND p.id > ${after.id}`;

  const rows = await prisma.$queryRaw<RankedPlaceRow[]>`
    SELECT p.id, ${relevance ?? Prisma.sql`NULL::float8`} AS sort
    FROM places p
    LEFT JOIN categories c ON c.id = p."categoryId"
    WHERE TRUE
      ${countryFilter(query)}
      ${areaFilter(query)}
      ${localityFilter(query)}
      ${categoryFilter(query)}
      ${textFilter(query)}
      ${bboxFilter(query)}
      ${resume}
    ORDER BY ${relevance ? Prisma.sql`sort DESC, p.id ASC` : Prisma.sql`p.id ASC`}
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

  const rows = await prisma.$queryRaw<RankedPlaceRow[]>`
    WITH route AS (
      SELECT ST_SetSRID(ST_GeomFromGeoJSON(${lineGeoJson}), 4326)::geography AS geog
    )
    SELECT p.id,
           ST_Distance(p.location, route.geog) AS sort
      FROM places p
      CROSS JOIN route
      JOIN countries co ON co.id = p."countryId" AND co.status = 'READY'
      LEFT JOIN categories c ON c.id = p."categoryId"
     WHERE ST_DWithin(p.location, route.geog, ${query.bufferMeters})
       ${categoryFilter({ categorySlug: query.categorySlug, limit: query.limit })}
       ${textFilter({ query: query.query, limit: query.limit })}
     ORDER BY sort ASC, p.id ASC
     LIMIT ${query.limit + 1}
  `;

  return hydratePlacePage(
    prisma,
    rows,
    query.limit,
    (row) => row.sort ?? undefined,
  );
}
