import { Prisma } from '@prisma/client';
import type { DataMapFilterDto, MissingField } from '../dto/data-map.dto';

/** From this zoom on, every point is drawn alone. */
export const SINGLE_POINTS_ZOOM = 13;
/** Groups per side of a tile: one every 64 pixels. */
const CELLS = 8;
/** Below this zoom a tile is too wide for the index of `geography`. */
const INDEXED_ZOOM = 6;

const MISSING: Record<MissingField, Prisma.Sql> = {
  category: Prisma.sql`p."categoryId" IS NULL`,
  address: Prisma.sql`coalesce(p.address, '') = ''`,
  phone: Prisma.sql`coalesce(p.phone, '') = ''`,
  openingHours: Prisma.sql`coalesce(p."openingHours", '') = ''`,
};

const all = (conditions: Array<Prisma.Sql | false | undefined | ''>) =>
  Prisma.join(
    [Prisma.sql`true`, ...conditions.filter((sql) => !!sql)],
    ' AND ',
  );

const named = (column: Prisma.Sql, q: string | undefined) => {
  const text = q?.trim().replace(/[\\%_]/g, '\\$&');
  return (
    text &&
    Prisma.sql`${column} LIKE '%' || lower(immutable_unaccent(${text})) || '%'`
  );
};
const inCountry = (country: string | undefined) =>
  country && Prisma.sql`k.code = ${country.toUpperCase()}`;

/** `p` is the place, `c` its category, `k` its country. */
export const placeConditions = (filter: DataMapFilterDto) =>
  all([
    inCountry(filter.country),
    named(Prisma.sql`p."nameNormalized"`, filter.q),
    filter.category && Prisma.sql`c.slug = ${filter.category}`,
    filter.source && Prisma.sql`p.source = ${filter.source}`,
    filter.missing && MISSING[filter.missing],
  ]);

/** `p` is the locality, `k` its country. */
export const localityConditions = (filter: DataMapFilterDto) =>
  all([
    Prisma.sql`p."isActive"`,
    inCountry(filter.country),
    named(Prisma.sql`p."nameNormalized"`, filter.q),
    filter.kind && Prisma.sql`p.kind = ${filter.kind}::"LocalityKind"`,
  ]);

/** `a` is the area, `k` its country. */
export const areaConditions = (filter: DataMapFilterDto) =>
  all([
    Prisma.sql`a."isActive"`,
    inCountry(filter.country),
    named(Prisma.sql`a."nameNormalized"`, filter.q),
    filter.level !== undefined && Prisma.sql`a.level = ${filter.level}`,
  ]);

export const missingCount = (field: MissingField) =>
  Prisma.sql`count(*) FILTER (WHERE ${MISSING[field]})::int`;

interface Points {
  from: Prisma.Sql;
  location: Prisma.Sql;
  where: Prisma.Sql;
  /** Columns of a point drawn alone. */
  columns: Prisma.Sql;
}

export const placePoints = (filter: DataMapFilterDto): Points => ({
  from: Prisma.sql`places p
    JOIN countries k ON k.id = p."countryId"
    LEFT JOIN categories c ON c.id = p."categoryId"`,
  location: Prisma.sql`p.location`,
  where: placeConditions(filter),
  columns: Prisma.sql`p.id, p.name, p.source, c.slug AS category, p.address, p.phone, p."openingHours"`,
});

export const localityPoints = (filter: DataMapFilterDto): Points => ({
  from: Prisma.sql`localities p JOIN countries k ON k.id = p."countryId"`,
  location: Prisma.sql`p.center`,
  where: localityConditions(filter),
  columns: Prisma.sql`p.id, p.name, p.kind::text AS kind, p.population, p."sourceRef"`,
});

/**
 * Tile of points, layer `points`. Seen from afar, neighbours are grouped: a
 * group has only `count`, a point alone has its own columns.
 */
export function pointsTile(
  { from, location, where, columns }: Points,
  z: number,
  x: number,
  y: number,
): Prisma.Sql {
  const near =
    z >= INDEXED_ZOOM
      ? Prisma.sql`${location} && ST_Transform(ST_TileEnvelope(${z}::int, ${x}::int, ${y}::int, margin => 0.05), 4326)::geography`
      : Prisma.sql`true`;
  const group =
    z >= SINGLE_POINTS_ZOOM
      ? Prisma.sql`h.id`
      : Prisma.sql`floor((ST_X(h.at) - ST_XMin(t.box)) * ${CELLS}::int / (ST_XMax(t.box) - ST_XMin(t.box))),
                   floor((ST_Y(h.at) - ST_YMin(t.box)) * ${CELLS}::int / (ST_YMax(t.box) - ST_YMin(t.box)))`;
  return Prisma.sql`
    WITH t AS (SELECT ST_TileEnvelope(${z}::int, ${x}::int, ${y}::int) AS box),
    hits AS (
      SELECT p.id, ST_Transform(${location}::geometry, 3857) AS at
        FROM ${from}
       WHERE ${near} AND ${where}
    ),
    grouped AS (
      SELECT count(*)::int AS count, min(h.id) AS id,
             ST_SetSRID(ST_MakePoint(avg(ST_X(h.at)), avg(ST_Y(h.at))), 3857) AS at
        FROM hits h CROSS JOIN t
       -- Each point belongs to one tile only, or it would be counted twice.
       WHERE ST_X(h.at) >= ST_XMin(t.box) AND ST_X(h.at) < ST_XMax(t.box)
         AND ST_Y(h.at) >= ST_YMin(t.box) AND ST_Y(h.at) < ST_YMax(t.box)
       GROUP BY ${group}
    )
    SELECT ST_AsMVT(m, 'points', 4096, 'geom') AS tile FROM (
      SELECT ST_AsMVTGeom(g.at, t.box, 4096, 64, true) AS geom,
             nullif(g.count, 1) AS count, one.*
        FROM grouped g CROSS JOIN t
        LEFT JOIN LATERAL (
          SELECT ${columns} FROM ${from} WHERE g.count = 1 AND p.id = g.id
        ) one ON true
    ) m`;
}

/** Tile of areas, layer `areas`. Small ones appear when the map comes closer. */
export function areasTile(
  filter: DataMapFilterDto,
  z: number,
  x: number,
  y: number,
): Prisma.Sql {
  return Prisma.sql`
    SELECT ST_AsMVT(m, 'areas', 4096, 'geom') AS tile FROM (
      SELECT ST_AsMVTGeom(
               ST_Transform(ST_Simplify(a.boundary, tile_pixel_degrees(${z}::int) / 2), 3857),
               ST_TileEnvelope(${z}::int, ${x}::int, ${y}::int), 4096, 64, true) AS geom,
             a.id, a.name, a.level, a."localType", a.population, a.source
        FROM admin_area a JOIN countries k ON k.id = a."countryId"
       WHERE a.boundary && ST_Transform(ST_TileEnvelope(${z}::int, ${x}::int, ${y}::int, margin => 0.02), 4326)
         AND ${areaConditions(filter)}
    ) m
    WHERE m.geom IS NOT NULL`;
}

/**
 * Tile of everything around the countries, layer `outside`: the map hides it.
 * Two boundaries of the same border never match exactly, hence the margin of
 * one pixel, which closes the gap between neighbours.
 */
export function outsideTile(
  { country }: DataMapFilterDto,
  z: number,
  x: number,
  y: number,
): Prisma.Sql {
  return Prisma.sql`
    WITH t AS (
      SELECT ST_TileEnvelope(${z}::int, ${x}::int, ${y}::int) AS box,
             ST_Transform(ST_TileEnvelope(${z}::int, ${x}::int, ${y}::int, margin => 0.05), 4326) AS near
    ),
    p AS (SELECT (ST_XMax(t.box) - ST_XMin(t.box)) / 512 AS pixel FROM t),
    inside AS (
      SELECT ST_Union(ST_Buffer(ST_MakeValid(ST_Transform(ST_Simplify(
               ST_ClipByBox2D(coalesce(k.boundary, k.bbox), t.near::box2d),
               tile_pixel_degrees(${z}::int) / 2, true), 3857)), p.pixel)) AS geom
        FROM countries k CROSS JOIN t CROSS JOIN p
       WHERE coalesce(k.boundary, k.bbox) && t.near
         AND ${all([inCountry(country)])}
    )
    SELECT ST_AsMVT(m, 'outside', 4096, 'geom') AS tile FROM (
      SELECT ST_AsMVTGeom(
               coalesce(ST_Difference(around.box, i.geom), around.box),
               t.box, 4096, 64, true) AS geom
        FROM inside i CROSS JOIN t CROSS JOIN p
       CROSS JOIN LATERAL (SELECT ST_Expand(t.box, p.pixel * 16) AS box) around
    ) m
    WHERE m.geom IS NOT NULL`;
}
