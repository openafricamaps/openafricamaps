import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { ImportContext, ImportOutcome } from '../import-engine.types';

/**
 * Lieux habités NOMMÉS — villes, villages, quartiers — depuis `osm_staging`,
 * vers `localities` (+ leurs alias dans `geo_names`).
 *
 * Même extrait et même chargement osm2pgsql que l'eau et la verdure : plus de
 * requête Overpass (limitée, par rectangle, souvent indisponible). Reprend
 * les règles de l'ancien script `import-osm-localities.ts` (retiré) :
 *   - un point OSM donne un centre seul ; un polygone donne centre ET contour ;
 *   - clé de reprise `sourceRef` ('node/…' | 'way/…' | 'relation/…'), quelle
 *     que soit la source : un nouvel import MET À JOUR, y compris les
 *     localités du script et celles dont le contour a été dérivé
 *     (DERIVED_VORONOI, qui gardent leur référence OSM) ;
 *   - pas de doublon recréé : une localité n'est pas créée si le pays en a
 *     déjà une de même nom, même genre, dans la même aire administrative —
 *     la clé de `scripts/dedupe-localities.ts`. OSM décrit souvent un
 *     quartier deux fois (un point ET un polygone) : le polygone l'emporte ;
 *   - slug unique par pays, homonymes départagés par le genre puis un
 *     compteur (« Missira » désigne des dizaines de quartiers) ;
 *   - un contour acquis (OSM ou dérivé) n'est jamais effacé par un point ;
 *   - localités hors des frontières du pays supprimées, puis rattachement
 *     à l'aire administrative (COD-AB) la plus fine qui contient leur centre.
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

/** 200 lignes × ~9 paramètres : loin de la limite de 65 535. */
const BATCH_SIZE = 200;

interface StagingLocality {
  sourceRef: string;
  name: string;
  nameNormalized: string;
  /** Aire administrative la plus fine contenant le centre (COD-AB). */
  areaId: string | null;
  place: string;
  lng: number;
  lat: number;
  /** MultiPolygon GeoJSON, pour un way / une relation fermés. */
  boundary: string | null;
  population: string | null;
  altNames: string[];
}

export async function importLocalities(
  prisma: PrismaService,
  context: ImportContext,
  outcome: ImportOutcome,
): Promise<void> {
  await context.log('Villes, villages et quartiers…');
  const rows = await readStaging(prisma, context.countryId);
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
  // Polygones d'abord : entre un point et un polygone du même quartier,
  // c'est le polygone qui est créé.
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

  const aliases = await writeAliases(prisma, context.countryId, rows);
  const pruned = await pruneOutsideCountry(prisma, context);
  const linked = await resolveAdminAreas(prisma, context.countryId);
  outcome.detail =
    `${toCreate.length} créée(s), ${toUpdate.length} mise(s) à jour, ` +
    `${duplicates} doublon(s) écarté(s), ` +
    `${aliases} alias, ${pruned} hors frontières supprimée(s), ` +
    `${linked} rattachement(s) administratif(s) modifié(s)`;
}

/**
 * Points et polygones `place=*` nommés. osm2pgsql : point → id du node ;
 * polygone → id du way (positif) ou de la relation (négatif).
 */
async function readStaging(
  prisma: PrismaService,
  countryId: string,
): Promise<StagingLocality[]> {
  const places = Object.keys(PLACE_TO_KIND);
  return prisma.$queryRaw<StagingLocality[]>(Prisma.sql`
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
      SELECT *, btrim(coalesce(tags -> 'name:fr', name, '')) AS label FROM src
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
           ARRAY(SELECT DISTINCT btrim(n)
                   FROM unnest(ARRAY[tags -> 'name:fr', tags -> 'name:en', tags -> 'alt_name',
                                     tags -> 'official_name', tags -> 'old_name']) n
                  WHERE btrim(coalesce(n, '')) NOT IN ('', label)) AS "altNames"
      FROM named
     WHERE label <> ''`);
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

/** Un contour n'est remplacé que par un vrai contour : un point n'efface rien. */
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
      -- Un vrai contour OSM remplace un contour dérivé : la source suit.
      source           = CASE WHEN v.boundary IS NOT NULL THEN 'OSM' ELSE l.source END,
      "updatedAt"      = now()
    FROM (VALUES ${Prisma.join(values)}) AS v(id, name, kind, lng, lat, boundary, population)
    WHERE l.id = v.id`;
}

/** Alias (`name:fr`, `alt_name`…) → `geo_names`, pour la recherche tolérante. */
async function writeAliases(
  prisma: PrismaService,
  countryId: string,
  rows: StagingLocality[],
): Promise<number> {
  const withAliases = rows.filter((r) => r.altNames.length > 0);
  if (withAliases.length === 0) return 0;
  const byRef = await osmLocalityIds(prisma, countryId);
  const entries = withAliases.flatMap((r) => {
    const id = byRef.get(r.sourceRef);
    return id ? r.altNames.map((name) => ({ id, name })) : [];
  });
  for (const batch of chunk(entries, BATCH_SIZE)) {
    const values = batch.map(
      (
        e,
      ) => Prisma.sql`(gen_random_uuid()::text, 'LOCALITY', ${e.id}, 'fr', ${e.name},
                         lower(immutable_unaccent(${e.name})), 'ALIAS', false, now())`,
    );
    await prisma.$executeRaw`
      INSERT INTO geo_names
        (id, "entityType", "entityId", lang, name, "nameNormalized", kind, "isPreferred", "createdAt")
      VALUES ${Prisma.join(values)}
      ON CONFLICT ("entityType", "entityId", lang, name) DO NOTHING`;
  }
  return entries.length;
}

/**
 * Supprime les localités dont le centre tombe hors de la frontière du pays
 * (l'extrait Geofabrik déborde sur les voisins). Sans frontière ADM0 en base,
 * rien n'est supprimé : une purge sur une emprise rectangulaire effacerait
 * de vraies localités frontalières.
 */
async function pruneOutsideCountry(
  prisma: PrismaService,
  context: ImportContext,
): Promise<number> {
  const [country] = await prisma.$queryRaw<Array<{ has: boolean }>>`
    SELECT boundary IS NOT NULL AS has FROM countries WHERE id = ${context.countryId}`;
  if (!country?.has) {
    await context.log(
      'Pas de frontière nationale (ADM0) en base : localités hors frontières conservées.',
      'warn',
    );
    return 0;
  }
  // Un lieu rattaché à une localité étrangère est détaché d'abord (clé étrangère).
  await prisma.$executeRaw`
    UPDATE places SET "localityId" = NULL, "updatedAt" = now()
     WHERE "localityId" IN (
       SELECT l.id FROM localities l JOIN countries c ON c.id = l."countryId"
        WHERE l."countryId" = ${context.countryId}
          AND NOT ST_Contains(c.boundary, l.center::geometry))`;
  return prisma.$executeRaw`
    DELETE FROM localities l USING countries c
     WHERE c.id = l."countryId" AND l."countryId" = ${context.countryId}
       AND NOT ST_Contains(c.boundary, l.center::geometry)`;
}

/** Aire administrative la plus fine contenant le centre de chaque localité. */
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

/** Localités du pays portant une référence OSM, par référence. */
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
