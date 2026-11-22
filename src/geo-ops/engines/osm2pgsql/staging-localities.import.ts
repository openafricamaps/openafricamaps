import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { ImportContext, ImportOutcome } from '../import-engine.types';
import { buildLocalityVoronoi } from './locality-voronoi.sql';

/**
 * Named populated places (cities, towns, villages, neighbourhoods) imported
 * from `osm_staging` into `localities` (+ multilingual aliases in `geo_names`),
 * followed by clipped Voronoi cells for urban neighbourhoods lacking polygons.
 */

/** `place=*` OSM → `LocalityKind`. */
const PLACE_TO_KIND: Record<string, string> = {
  city: 'CITY',
  town: 'TOWN',
  village: 'VILLAGE',
  hamlet: 'HAMLET',
  suburb: 'SUBURB',
  quarter: 'QUARTER',
  neighbourhood: 'NEIGHBOURHOOD',
};

const ALIAS_LANG_KEYS: Array<{ tag: string; lang: string }> = [
  { tag: 'name:fr', lang: 'fr' },
  { tag: 'name:en', lang: 'en' },
  { tag: 'name:ar', lang: 'ar' },
  { tag: 'name:pt', lang: 'pt' },
  { tag: 'name:sw', lang: 'sw' },
  { tag: 'alt_name', lang: 'und' },
  { tag: 'official_name', lang: 'und' },
  { tag: 'old_name', lang: 'und' },
  { tag: 'short_name', lang: 'und' },
];

/** 200 rows × ~9 params: well under PostgreSQL's 65,535 bind limit. */
const BATCH_SIZE = 200;

interface StagingLocality {
  sourceRef: string;
  name: string;
  nameNormalized: string;
  /** Finest administrative area containing the centre (ADM1..ADM4). */
  areaId: string | null;
  place: string;
  lng: number;
  lat: number;
  /** MultiPolygon GeoJSON, for a closed way / relation. */
  boundary: string | null;
  population: string | null;
  altNames: Array<{ lang: string; name: string }>;
}

export async function importLocalities(
  prisma: PrismaService,
  context: ImportContext,
  outcome: ImportOutcome,
): Promise<void> {
  await context.log('Cities, villages and neighbourhoods…');
  const country = await prisma.country.findUnique({
    where: { id: context.countryId },
    select: { defaultLocale: true },
  });
  const locale = country?.defaultLocale || 'en';
  const rows = await readStaging(prisma, context.countryId, locale);
  outcome.processed += rows.length;

  const bySourceRef = await osmLocalityIds(prisma, context.countryId);
  const known = await prisma.$queryRaw<
    Array<{ slug: string; key: string | null }>
  >`
    SELECT slug,
           CASE WHEN "adminAreaId" IS NOT NULL
                THEN "nameNormalized" || '|' || kind::text || '|' || "adminAreaId" END AS key
      FROM localities WHERE "countryId" = ${context.countryId}`;
  const taken = new Set(known.map((r) => r.slug));
  const present = new Set(known.flatMap((r) => (r.key ? [r.key] : [])));

  const toCreate: Array<StagingLocality & { slug: string; kind: string }> = [];
  const toUpdate: Array<StagingLocality & { id: string; kind: string }> = [];
  let duplicates = 0;
  // Polygons first: when OSM has both a point and polygon for the same area, polygon wins.
  const ordered = [...rows].sort(
    (a, b) => Number(b.boundary !== null) - Number(a.boundary !== null),
  );
  for (const row of ordered) {
    const kind = PLACE_TO_KIND[row.place];
    const id = bySourceRef.get(row.sourceRef);
    if (id) {
      toUpdate.push({ ...row, kind, id });
      continue;
    }
    if (row.areaId) {
      const key = `${row.nameNormalized}|${kind}|${row.areaId}`;
      if (present.has(key)) {
        duplicates += 1;
        continue;
      }
      present.add(key);
    }
    const base = slugify(row.name) || 'localite';
    let slug = base;
    if (taken.has(slug)) slug = `${base}-${kind.toLowerCase()}`;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    taken.add(slug);
    toCreate.push({ ...row, kind, slug });
  }

  for (const batch of chunk(toCreate, BATCH_SIZE)) {
    await insertBatch(prisma, context.countryId, batch);
  }
  for (const batch of chunk(toUpdate, BATCH_SIZE)) {
    await updateBatch(prisma, batch);
  }
  outcome.created += toCreate.length;
  outcome.updated += toUpdate.length;
  outcome.skipped += duplicates;

  const pruned = await pruneOutsideCountry(prisma, context);
  const aliases = await writeGeoNames(prisma, context.countryId, locale, rows);
  const linked = await resolveAdminAreas(prisma, context.countryId);
  const voronoi = await buildLocalityVoronoi(prisma, context.countryId);
  outcome.detail =
    `${toCreate.length} created, ${toUpdate.length} updated, ` +
    `${duplicates} duplicate(s) skipped, ` +
    `${aliases} geo_name(s), ${pruned} outside-border removed, ` +
    `${linked} admin link(s), ${voronoi} Voronoi cell(s)`;
}

/**
 * Points and polygons `place=*` with names. Uses country `defaultLocale`
 * (`name:<locale>`, falling back to OSM `name`, `name:en`, `name:fr`).
 */
async function readStaging(
  prisma: PrismaService,
  countryId: string,
  locale: string,
): Promise<StagingLocality[]> {
  const places = Object.keys(PLACE_TO_KIND);
  const localeKey = `name:${locale}`;
  const rawRows = await prisma.$queryRaw<
    Array<{
      sourceRef: string;
      name: string;
      nameNormalized: string;
      areaId: string | null;
      place: string;
      lng: number;
      lat: number;
      boundary: string | null;
      population: string | null;
      altNamesJson: Array<{ lang: string; name: string }> | null;
    }>
  >(Prisma.sql`
    WITH src AS (
      SELECT 'node/' || osm_id AS "sourceRef", place, name, tags, way,
             NULL::geometry AS area
        FROM osm_staging.planet_osm_point
       WHERE place = ANY (${places}::text[])
      UNION ALL
      SELECT CASE WHEN osm_id < 0 THEN 'relation/' || -osm_id ELSE 'way/' || osm_id END,
             place, name, tags, ST_PointOnSurface(way), way
        FROM osm_staging.planet_osm_polygon
       WHERE place = ANY (${places}::text[])
    ), named AS (
      SELECT *,
             btrim(coalesce(
               tags -> ${localeKey},
               name,
               tags -> 'name:en',
               tags -> 'name:fr',
               ''
             )) AS label
        FROM src
    )
    SELECT "sourceRef", label AS name, place,
           lower(immutable_unaccent(label)) AS "nameNormalized",
           (SELECT a.id
              FROM admin_area_parts ap
              JOIN admin_area a ON a.id = ap."areaId"
             WHERE ap.geom && named.way AND ST_Contains(ap.geom, named.way)
               AND a."countryId" = ${countryId}
             ORDER BY a.level DESC
             LIMIT 1) AS "areaId",
           ST_X(way) AS lng, ST_Y(way) AS lat,
           CASE WHEN area IS NOT NULL THEN ST_AsGeoJSON(ST_Multi(area)) END AS boundary,
           tags -> 'population' AS population,
           (
             SELECT jsonb_agg(DISTINCT jsonb_build_object('lang', entry.lang, 'name', btrim(entry.val)))
               FROM (
                 SELECT v.lang, v.val
                   FROM (VALUES ${Prisma.join(
                     ALIAS_LANG_KEYS.map(
                       (k) => Prisma.sql`(${k.lang}, tags -> ${k.tag})`,
                     ),
                   )}) AS v(lang, val)
                  WHERE btrim(coalesce(v.val, '')) NOT IN ('', label)
                 UNION ALL
                 SELECT 'und', btrim(name)
                   WHERE name IS NOT NULL AND btrim(name) NOT IN ('', label)
               ) entry
           ) AS "altNamesJson"
      FROM named
     WHERE label <> ''`);

  return rawRows.map((row) => ({
    sourceRef: row.sourceRef,
    name: row.name,
    nameNormalized: row.nameNormalized,
    areaId: row.areaId,
    place: row.place,
    lng: row.lng,
    lat: row.lat,
    boundary: row.boundary,
    population: row.population,
    altNames: Array.isArray(row.altNamesJson) ? row.altNamesJson : [],
  }));
}

async function insertBatch(
  prisma: PrismaService,
  countryId: string,
  batch: Array<StagingLocality & { slug: string; kind: string }>,
): Promise<void> {
  const values = batch.map(
    (r) => Prisma.sql`(
      gen_random_uuid()::text, ${countryId}, ${r.kind}::"LocalityKind", ${r.name},
      lower(immutable_unaccent(${r.name})), ${r.slug},
      ST_SetSRID(ST_MakePoint(${r.lng}::float8, ${r.lat}::float8), 4326)::geography,
      ${boundaryExpr(r.boundary)}, ${population(r.population)}::int,
      'OSM', ${r.sourceRef}, true, now(), now())`,
  );
  await prisma.$executeRaw`
    INSERT INTO localities
      (id, "countryId", kind, name, "nameNormalized", slug, center, boundary,
       population, source, "sourceRef", "isActive", "createdAt", "updatedAt")
    VALUES ${Prisma.join(values)}
    ON CONFLICT ("countryId", slug) DO NOTHING`;
}

/** A real OSM polygon overwrites a derived boundary; a point never deletes a polygon. */
async function updateBatch(
  prisma: PrismaService,
  batch: Array<StagingLocality & { id: string; kind: string }>,
): Promise<void> {
  const values = batch.map(
    (
      r,
    ) => Prisma.sql`(${r.id}, ${r.name}, ${r.kind}, ${r.lng}::float8, ${r.lat}::float8,
                       ${r.boundary}::text, ${population(r.population)}::int)`,
  );
  await prisma.$executeRaw`
    UPDATE localities l SET
      name             = v.name,
      "nameNormalized" = lower(immutable_unaccent(v.name)),
      kind             = v.kind::"LocalityKind",
      center           = ST_SetSRID(ST_MakePoint(v.lng, v.lat), 4326)::geography,
      boundary         = CASE WHEN v.boundary IS NOT NULL
                              THEN ST_CollectionExtract(ST_MakeValid(ST_GeomFromGeoJSON(v.boundary)), 3)
                              ELSE l.boundary END,
      population       = COALESCE(v.population, l.population),
      source           = CASE WHEN v.boundary IS NOT NULL THEN 'OSM' ELSE l.source END,
      "updatedAt"      = now()
    FROM (VALUES ${Prisma.join(values)}) AS v(id, name, kind, lng, lat, boundary, population)
    WHERE l.id = v.id`;
}

/**
 * Indexes every active locality's primary name (`OFFICIAL`, preferred) plus
 * multilingual OSM aliases (`name:fr`, `name:en`, `name:ar`, `alt_name`…) into
 * `geo_names` so forward geocoding and autocomplete always find neighbourhoods,
 * towns and villages regardless of whether they have OSM aliases.
 */
async function writeGeoNames(
  prisma: PrismaService,
  countryId: string,
  defaultLocale: string,
  rows: StagingLocality[],
): Promise<number> {
  // 1. Primary names directly from persisted active localities of this country.
  const primaryInserted = await prisma.$executeRaw`
    INSERT INTO geo_names
      (id, "entityType", "entityId", lang, name, "nameNormalized", kind, "isPreferred", "createdAt")
    SELECT gen_random_uuid()::text, 'LOCALITY', l.id, ${defaultLocale}, l.name,
           l."nameNormalized", 'OFFICIAL', true, now()
      FROM localities l
     WHERE l."countryId" = ${countryId}
       AND l."isActive" = true
       AND btrim(l.name) <> ''
    ON CONFLICT ("entityType", "entityId", lang, name) DO NOTHING`;

  // 2. Multilingual & alternative aliases from OSM tags.
  const withAliases = rows.filter((r) => r.altNames.length > 0);
  let aliasCount = 0;
  if (withAliases.length > 0) {
    const byRef = await osmLocalityIds(prisma, countryId);
    const entries = withAliases.flatMap((r) => {
      const id = byRef.get(r.sourceRef);
      return id
        ? r.altNames.map((alias) => ({
            id,
            lang: alias.lang,
            name: alias.name,
          }))
        : [];
    });
    for (const batch of chunk(entries, BATCH_SIZE)) {
      const values = batch.map(
        (
          e,
        ) => Prisma.sql`(gen_random_uuid()::text, 'LOCALITY', ${e.id}, ${e.lang}, ${e.name},
                           lower(immutable_unaccent(${e.name})), 'ALIAS', false, now())`,
      );
      await prisma.$executeRaw`
        INSERT INTO geo_names
          (id, "entityType", "entityId", lang, name, "nameNormalized", kind, "isPreferred", "createdAt")
        VALUES ${Prisma.join(values)}
        ON CONFLICT ("entityType", "entityId", lang, name) DO NOTHING`;
    }
    aliasCount = entries.length;
  }

  return Number(primaryInserted) + aliasCount;
}

async function pruneOutsideCountry(
  prisma: PrismaService,
  context: ImportContext,
): Promise<number> {
  const [country] = await prisma.$queryRaw<Array<{ has: boolean }>>`
    SELECT boundary IS NOT NULL AS has FROM countries WHERE id = ${context.countryId}`;
  if (!country?.has) {
    await context.log(
      'No national ADM0 boundary in database: cross-border localities kept.',
      'warn',
    );
    return 0;
  }
  await prisma.$executeRaw`
    UPDATE places SET "localityId" = NULL
     WHERE "localityId" IN (
       SELECT l.id FROM localities l JOIN countries c ON c.id = l."countryId"
        WHERE l."countryId" = ${context.countryId}
          AND NOT ST_Contains(c.boundary, l.center::geometry))`;
  await prisma.$executeRaw`
    DELETE FROM geo_names
     WHERE "entityType" = 'LOCALITY'
       AND "entityId" IN (
         SELECT l.id FROM localities l JOIN countries c ON c.id = l."countryId"
          WHERE l."countryId" = ${context.countryId}
            AND NOT ST_Contains(c.boundary, l.center::geometry))`;
  return prisma.$executeRaw`
    DELETE FROM localities l USING countries c
     WHERE c.id = l."countryId" AND l."countryId" = ${context.countryId}
       AND NOT ST_Contains(c.boundary, l.center::geometry)`;
}

async function resolveAdminAreas(
  prisma: PrismaService,
  countryId: string,
): Promise<number> {
  return prisma.$executeRaw`
    WITH resolved AS (
      SELECT l.id AS locality_id,
             (SELECT a.id
                FROM admin_area_parts ap
                JOIN admin_area a ON a.id = ap."areaId"
               WHERE ap.geom && l.center::geometry
                 AND ST_Contains(ap.geom, l.center::geometry)
                 AND a."countryId" = l."countryId"
               ORDER BY a.level DESC
               LIMIT 1) AS area_id
        FROM localities l
       WHERE l."countryId" = ${countryId}
    )
    UPDATE localities l
       SET "adminAreaId" = r.area_id, "updatedAt" = now()
      FROM resolved r
     WHERE l.id = r.locality_id AND r.area_id IS NOT NULL
       AND l."adminAreaId" IS DISTINCT FROM r.area_id`;
}

async function osmLocalityIds(
  prisma: PrismaService,
  countryId: string,
): Promise<Map<string, string>> {
  const rows = await prisma.$queryRaw<Array<{ sourceRef: string; id: string }>>`
    SELECT "sourceRef", id FROM localities
     WHERE "countryId" = ${countryId}
       AND "sourceRef" ~ '^(node|way|relation)/[0-9]+$'`;
  return new Map(rows.map((r) => [r.sourceRef, r.id]));
}

function boundaryExpr(boundary: string | null): Prisma.Sql {
  return boundary
    ? Prisma.sql`ST_CollectionExtract(ST_MakeValid(ST_GeomFromGeoJSON(${boundary})), 3)`
    : Prisma.sql`NULL`;
}

function population(raw: string | null): number | null {
  const n = Number(raw);
  return raw !== null && Number.isFinite(n) ? Math.round(n) : null;
}

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}
