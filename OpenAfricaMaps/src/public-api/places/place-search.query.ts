import { numberSetting } from '../../settings/number-settings';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { decodeCursor, invalidCursor } from '../pagination';
import {
  countryFilter,
  areaFilter,
  localityFilter,
  sourceFilter,
  categoryFilter,
  textFilter,
  textRelevance,
  bboxFilter,
} from './place-filters.sql';
import { hydratePlacePage, type RankedPlaceRow } from './place-hydrate';
import { typedPlaceFilter } from './typed-place-filter.sql';
import {
  MAX_RADIUS_METERS,
  type AlongRoutePlaceQuery,
  type PlacePage,
  type PlaceQuery,
} from './place-query.types';

/**
 * « pharmacie hamdallaye » cherche d'abord un type dans un lieu nommé ; sans
 * résultat (faute de frappe, quartier inconnu), la recherche par nom reprend.
 */
async function searchText(
  text: string | undefined,
  search: (filter: Prisma.Sql, typed: boolean) => Promise<PlacePage>,
): Promise<PlacePage> {
  const typed = typedPlaceFilter(text);
  if (typed) {
    const page = await search(typed, true);
    if (page.places.length > 0) return page;
  }
  return search(textFilter({ query: text, limit: 0 }), false);
}

/**
 * Recherche par proximité — triée par distance croissante.
 *
 * Pagination par curseur sur (distance, id) : contrairement à OFFSET, le coût
 * ne croît pas avec le numéro de page, et aucun `COUNT(*) OVER()` n'est
 * calculé à chaque appel.
 */
export function listPlacesByProximity(
  prisma: PrismaService,
  query: PlaceQuery,
): Promise<PlacePage> {
  return searchText(query.query, (filter, typed) =>
    // Le quartier demandé peut être plus loin que le rayon par défaut.
    nearestPlaces(prisma, query, filter, typed ? MAX_RADIUS_METERS : undefined),
  );
}

async function nearestPlaces(
  prisma: PrismaService,
  query: PlaceQuery,
  text: Prisma.Sql,
  defaultRadius = numberSetting('OAM_DEFAULT_RADIUS_METERS'),
): Promise<PlacePage> {
  const near = query.near!;
  const radius = Math.min(
    query.radiusMeters ?? defaultRadius,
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
      ${sourceFilter(query)}
      ${text}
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
export function listPlacesByFilters(
  prisma: PrismaService,
  query: PlaceQuery,
): Promise<PlacePage> {
  return searchText(query.query, (filter) =>
    filteredPlaces(prisma, query, filter),
  );
}

async function filteredPlaces(
  prisma: PrismaService,
  query: PlaceQuery,
  text: Prisma.Sql,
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
      ${sourceFilter(query)}
      ${text}
      ${bboxFilter(query)}
      ${resume}
    ORDER BY ${relevance ? Prisma.sql`sort DESC, p.id ASC` : Prisma.sql`p.id ASC`}
    LIMIT ${query.limit + 1}
  `;

  return hydratePlacePage(prisma, rows, query.limit, () => undefined);
}

/** Places within `bufferMeters` of a GeoJSON LineString route, ordered by route distance. */
export function listPlacesAlongRoute(
  prisma: PrismaService,
  query: AlongRoutePlaceQuery,
): Promise<PlacePage> {
  return searchText(query.query, (filter) =>
    placesAlongRoute(prisma, query, filter),
  );
}

async function placesAlongRoute(
  prisma: PrismaService,
  query: AlongRoutePlaceQuery,
  text: Prisma.Sql,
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
       ${text}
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
