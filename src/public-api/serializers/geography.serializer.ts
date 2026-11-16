import type { Prisma } from '@prisma/client';

// ─── Pays ───────────────────────────────────────────────────────────────────

/** Sélection Prisma correspondant exactement à `serializeCountry`. */
export const PUBLIC_COUNTRY_SELECT = {
  id: true,
  code: true,
  iso3: true,
  name: true,
  status: true,
  osmDataTimestamp: true,
  timezone: true,
  defaultLocale: true,
  defaultZoom: true,
  levelLabels: {
    select: { level: true, nameSingular: true, namePlural: true },
    orderBy: { level: 'asc' },
  },
} as const;

export type PublicCountryRow = Prisma.CountryGetPayload<{
  select: typeof PUBLIC_COUNTRY_SELECT;
}>;

export interface PublicCountry {
  code: string;
  iso3: string | null;
  name: string;
  status: string;
  /** Replication timestamp of the OSM data served for this country. */
  osmDataTimestamp: string | null;
  timezone: string | null;
  defaultLocale: string | null;
  map: {
    center: { latitude: number; longitude: number } | null;
    defaultZoom: number | null;
  };
  /**
   * Libellés des niveaux administratifs de CE pays. C'est ce qui permet à un
   * client d'afficher « Région » au Mali et « Département » au Bénin sans
   * aucune connaissance codée en dur.
   */
  levelLabels: Array<{ level: number; singular: string; plural: string }>;
}

export function serializeCountry(
  row: PublicCountryRow,
  centroid?: { latitude: number; longitude: number } | null,
): PublicCountry {
  return {
    code: row.code,
    iso3: row.iso3 ?? null,
    name: row.name,
    status: row.status,
    osmDataTimestamp: row.osmDataTimestamp?.toISOString() ?? null,
    timezone: row.timezone ?? null,
    defaultLocale: row.defaultLocale ?? null,
    map: {
      center: centroid ?? null,
      defaultZoom: row.defaultZoom ?? null,
    },
    levelLabels: (row.levelLabels ?? []).map((l) => ({
      level: l.level,
      singular: l.nameSingular,
      plural: l.namePlural,
    })),
  };
}

// ─── Aires administratives ──────────────────────────────────────────────────

export interface PublicArea {
  id: string;
  name: string;
  slug: string;
  level: number;
  localType: string | null;
  countryCode: string | null;
  parentId: string | null;
}

/** Colonnes d'une aire exposées publiquement — partagée par les requêtes de liste, détail et fil d'Ariane. */
export const PUBLIC_AREA_SELECT = {
  id: true,
  name: true,
  slug: true,
  level: true,
  localType: true,
  parentId: true,
  country: { select: { code: true } },
} as const;

export type PublicAreaRow = Prisma.AdminAreaGetPayload<{
  select: typeof PUBLIC_AREA_SELECT;
}>;

export function serializeArea(row: PublicAreaRow): PublicArea {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    level: row.level,
    localType: row.localType ?? null,
    countryCode: row.country?.code ?? null,
    parentId: row.parentId ?? null,
  };
}
