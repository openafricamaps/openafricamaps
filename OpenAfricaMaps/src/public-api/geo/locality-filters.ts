import { Prisma } from '@prisma/client';

/** Filtres de `/localities`. */
export interface LocalityListParams {
  countryCode?: string;
  query?: string;
  kind?: string;
  areaId?: string;
  limit: number;
  /**
   * Joint le polygone de chaque localité, en GeoJSON.
   *
   * Optionnel et non systématique : un polygone de quartier pèse des ordres
   * de grandeur de plus que le reste de la ligne, et l'immense majorité des
   * appels — une liste déroulante, une autocomplétion — n'en a aucun usage.
   */
  withGeometry?: boolean;
}

/** Clauses `AND …` du filtre, dans l'ordre où la requête les attend. */
export function localityFilters(params: LocalityListParams): Prisma.Sql[] {
  const filters: Prisma.Sql[] = [];

  if (params.countryCode) {
    filters.push(Prisma.sql`AND lower(c.code) = lower(${params.countryCode})`);
  }
  if (params.kind) {
    const kinds = params.kind
      .split(',')
      .map((k) => k.trim().toUpperCase())
      .filter(Boolean);
    if (kinds.length === 1) {
      filters.push(Prisma.sql`AND l.kind::text = ${kinds[0]}`);
    } else if (kinds.length > 1) {
      filters.push(
        Prisma.sql`AND l.kind::text IN (${Prisma.join(kinds.map((k) => Prisma.sql`${k}`))})`,
      );
    }
  }
  if (params.withGeometry) {
    filters.push(Prisma.sql`AND l.boundary IS NOT NULL`);
  }
  if (params.areaId) {
    // L'aire ET toutes ses descendantes, via l'opérateur ltree.
    filters.push(Prisma.sql`AND l."adminAreaId" IN (
      SELECT a.id FROM admin_area a
      WHERE a.path <@ (SELECT path FROM admin_area WHERE id = ${params.areaId})
    )`);
  }
  const name = searchedName(params.query);
  if (name) {
    filters.push(Prisma.sql`AND (
      l."nameNormalized" % ${name}
      OR position(${name} in l."nameNormalized") > 0
    )`);
  }

  return filters;
}

/**
 * Ordre de la liste : alphabétique, sauf quand un nom est cherché. Le nom
 * exact vient alors en tête, puis les noms qui commencent par le texte, ceux
 * qui le contiennent, et ceux qui lui ressemblent.
 *
 * L'identifiant départage les homonymes : sans lui, leur ordre pourrait
 * changer d'un appel à l'autre.
 */
export function localityOrder(query?: string): Prisma.Sql {
  const name = searchedName(query);
  if (!name) return Prisma.sql`l.name ASC, l.id ASC`;

  return Prisma.sql`CASE
      WHEN l."nameNormalized" = ${name} THEN 0
      WHEN starts_with(l."nameNormalized", ${name}) THEN 1
      WHEN position(${name} in l."nameNormalized") > 0 THEN 2
      ELSE 3
    END,
    similarity(l."nameNormalized", ${name}) DESC,
    l.name ASC, l.id ASC`;
}

/** Le texte cherché, écrit comme `nameNormalized` ; `null` sans texte. */
function searchedName(query?: string): Prisma.Sql | null {
  const text = query?.trim().toLowerCase();
  return text ? Prisma.sql`lower(immutable_unaccent(${text}))` : null;
}
