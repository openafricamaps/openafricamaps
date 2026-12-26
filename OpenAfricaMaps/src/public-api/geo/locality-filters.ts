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
  if (params.query && params.query.trim().length > 0) {
    const needle = params.query.trim().toLowerCase();
    filters.push(Prisma.sql`AND (
      l."nameNormalized" % lower(immutable_unaccent(${needle}))
      OR position(lower(immutable_unaccent(${needle})) in l."nameNormalized") > 0
    )`);
  }

  return filters;
}
