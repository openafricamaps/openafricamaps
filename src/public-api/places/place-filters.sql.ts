import { Prisma } from '@prisma/client';
import {
  boundSearchQuery,
  escapeLikePattern,
} from '../../common/utils/sql-like.util';
import type { PlaceQuery } from './place-query.types';

/** Only countries whose data is READY are served; `country` narrows further. */
export function countryFilter(q: PlaceQuery): Prisma.Sql {
  if (q.countryCode) {
    return Prisma.sql`AND p."countryId" = (SELECT id FROM countries WHERE lower(code) = lower(${q.countryCode}) AND status = 'READY')`;
  }
  return Prisma.sql`AND p."countryId" IN (SELECT id FROM countries WHERE status = 'READY')`;
}

/**
 * `area` désigne l'aire ET TOUTES SES DESCENDANTES.
 *
 * C'est l'opérateur ltree `<@` qui le permet en un seul test indexé : demander
 * « les lieux de Bamako » doit inclure ceux de la Commune VI, sans que le
 * client ait à énumérer les sous-aires.
 */
export function areaFilter(q: PlaceQuery): Prisma.Sql {
  if (!q.areaId) return Prisma.empty;
  return Prisma.sql`AND p."adminAreaId" IN (
    SELECT a.id FROM admin_area a
    WHERE a.path <@ (SELECT path FROM admin_area WHERE id = ${q.areaId})
  )`;
}

export function localityFilter(q: PlaceQuery): Prisma.Sql {
  return q.localityId
    ? Prisma.sql`AND p."localityId" = ${q.localityId}`
    : Prisma.empty;
}

export function categoryFilter(q: PlaceQuery): Prisma.Sql {
  return q.categorySlug
    ? Prisma.sql`AND (c.slug = ${q.categorySlug} OR p."categoryId" = ${q.categorySlug})`
    : Prisma.empty;
}

export function sourceFilter(q: PlaceQuery): Prisma.Sql {
  return q.source
    ? Prisma.sql`AND p.source = ${q.source.toUpperCase()}`
    : Prisma.empty;
}

/**
 * Recherche textuelle par trigrammes, insensible aux accents.
 *
 * `nameNormalized` est alimenté par le backfill et indexé en GIN trigramme :
 * « segou » trouve « Ségou » sans que le client ait à s'en préoccuper. Chaque
 * branche du OR a son index : une seule sans index, et toute la table est lue.
 */
export function textFilter(q: PlaceQuery): Prisma.Sql {
  const needle = searchNeedle(q);
  if (!needle) return Prisma.empty;
  const escaped = escapeLikePattern(needle);
  return Prisma.sql`AND (
    p."nameNormalized" % lower(immutable_unaccent(${needle}))
    OR p."nameNormalized" LIKE '%' || lower(immutable_unaccent(${escaped})) || '%' ESCAPE '\'
    OR lower(immutable_unaccent(p.address)) LIKE '%' || lower(immutable_unaccent(${escaped})) || '%' ESCAPE '\'
  )`;
}

/** Pertinence du nom face au texte cherché, `null` sans texte. */
export function textRelevance(q: PlaceQuery): Prisma.Sql | null {
  const needle = searchNeedle(q);
  return needle
    ? Prisma.sql`similarity(p."nameNormalized", lower(immutable_unaccent(${needle})))::float8`
    : null;
}

function searchNeedle(q: PlaceQuery): string {
  return boundSearchQuery(q.query ?? '').toLowerCase();
}

export function bboxFilter(q: PlaceQuery): Prisma.Sql {
  if (!q.bbox) return Prisma.empty;
  const { west, south, east, north } = q.bbox;
  // `&&` est un test de rectangle englobant accéléré par l'index GiST ; les
  // comparaisons scalaires qui suivent sont le test exact.
  return Prisma.sql`
    AND p.location && ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)::geography
    AND p.latitude BETWEEN ${south} AND ${north}
    AND p.longitude BETWEEN ${west} AND ${east}`;
}
