import { numberSetting } from '../../../settings/number-settings';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import {
  boundSearchQuery,
  escapeLikePattern,
} from '../../../common/utils/sql-like.util';
import { PrismaService } from '../../../prisma/prisma.service';
import type { LatLng } from '../../coordinates';
import type {
  GeocodingAddress,
  GeocodingResult,
  GeocodingReverseOptions,
  GeocodingSearchOptions,
} from '../geocoding.types';
import {
  matchKind,
  normalizeQuery,
  queryTokens,
  score,
  tokenCoverage,
  typeQuery,
} from './local-query';

/** Candidates kept per source before ranking: enough to rank well, few enough to stay fast. */
const CANDIDATES = 60;

/** For a type alone, read first: in a town it gives every candidate. */
const NEAREST_METERS = 50_000;

/** Reverse geocoding: street and place within these distances (m) of the point. */
const REVERSE_STREET_METERS = 60;
const REVERSE_POI_METERS = 30;
/** From this zoom (≈ building level), a nearby place wins over the street. */
const REVERSE_POI_ZOOM = 18;

interface StreetRow {
  name: string;
  roadClass: string;
  searchText: string;
  lng: number;
  lat: number;
  sim: number;
  dist: number | null;
}

interface PoiSearchRow {
  id: string;
  name: string;
  category: string;
  osmKey: string;
  address: string | null;
  nameSearch: string;
  geoContext?: string | null;
  lng: number;
  lat: number;
  sim: number;
  dist: number | null;
}

interface Where {
  suburb: string | null;
  city: string | null;
  state: string | null;
  countryCode: string | null;
  countryName: string | null;
}

interface Candidate {
  rank: number;
  lng: number;
  lat: number;
  build: (where: Where) => GeocodingResult;
}

/**
 * Geocoding from the installation's own data, with no third-party service:
 *
 * - **streets**: `streets` (named OSM roads), by normalized name and trigram
 *   index ("avenue de l'oua", "rue 14");
 * - **places**: `places` (pharmacies, schools, markets…), by name or by type
 *   ("pharmacie" finds pharmacies whose name lacks the word);
 * - the **address** of each result (neighbourhood, city, region, country):
 *   `localities`, `admin_area` and `countries`.
 *
 * Neighbourhoods, cities and villages themselves are answered upstream from
 * the `geo_names` index (`geo-search-geocode.ts`).
 *
 * Only countries whose data is READY are searched.
 */
@Injectable()
export class LocalGeocodingProvider {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    query: string,
    options: GeocodingSearchOptions = {},
  ): Promise<GeocodingResult[]> {
    const normalized = normalizeQuery(boundSearchQuery(query));
    if (normalized.length < 2) return [];

    const limit = options.limit ?? numberSetting('GEOCODING_LIMIT');
    const countries = await this.readyCountries(options.countryCodes ?? null);
    if (countries.length === 0) return [];
    const bias = options.bias;

    const [streets, pois, byType] = await Promise.all([
      this.streets(normalized, countries, bias),
      this.pois(normalized, countries, bias),
      this.poisOfType(normalized, countries, bias),
    ]);

    const seen = new Set<string>();
    const candidates: Candidate[] = [];
    // With two words or more, a result containing less than half of them is
    // not an answer (a street "Bamako" for "aéroport bamako sénou").
    const needsCoverage = queryTokens(normalized).length >= 2;
    const type = typeQuery(normalized);
    const wantedCategories = new Set(type?.categories ?? []);

    for (const s of streets) {
      if (needsCoverage && tokenCoverage(s.searchText, normalized) < 0.5)
        continue;
      candidates.push({
        rank: score({
          kind: matchKind(s.searchText, normalized),
          similarity: s.sim,
          roadClass: s.roadClass,
          distanceMeters: s.dist,
          coverage: tokenCoverage(s.searchText, normalized),
        }),
        lng: s.lng,
        lat: s.lat,
        build: (w) => ({
          providerId: `street:${s.name.toLowerCase()}`,
          displayName: label(s.name, w),
          latitude: s.lat,
          longitude: s.lng,
          type: s.roadClass,
          category: 'highway',
          address: addressOf(w, { road: s.name }),
        }),
      });
    }

    const namedIds = new Set(pois.map((p) => p.id));
    // Process `byType` before `pois` so typed candidates keep their `geoContext`
    // (locality + admin area names) when the same place appears in both queries.
    for (const p of [...byType, ...pois]) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      // "pharmacie": a real pharmacy (the category) ranks above a place that
      // only carries the word in its name.
      const isType = wantedCategories.has(p.category);
      if (
        !isType &&
        needsCoverage &&
        tokenCoverage(p.nameSearch, normalized) < 0.5
      ) {
        continue;
      }
      const named = namedIds.has(p.id);
      const searchable = p.geoContext
        ? `${p.nameSearch} ${p.geoContext}`
        : p.nameSearch;
      const nameRestHits =
        isType && type?.rest.length
          ? type.rest.filter((t) => p.nameSearch.includes(t)).length
          : 0;
      const ctxRestHits =
        isType && type?.rest.length
          ? type.rest.filter((t) => searchable.includes(t)).length
          : 0;
      const typeCoverage =
        isType && type?.rest.length
          ? (nameRestHits * 1.0 + (ctxRestHits - nameRestHits) * 0.75) /
            type.rest.length
          : tokenCoverage(p.nameSearch, normalized);
      candidates.push({
        rank: score({
          kind: isType
            ? type?.rest.length
              ? p.nameSearch.trim() === normalized
                ? 'exact'
                : ctxRestHits === type.rest.length
                  ? 'prefix'
                  : ctxRestHits > 0
                    ? 'word'
                    : 'fuzzy'
              : 'exact'
            : named
              ? matchKind(p.nameSearch, normalized)
              : 'word',
          similarity: p.sim,
          distanceMeters: p.dist,
          categoryHit: isType,
          coverage: typeCoverage,
        }),
        lng: p.lng,
        lat: p.lat,
        build: (w) => ({
          providerId: `place:${p.id}`,
          displayName: label(p.name, w),
          latitude: p.lat,
          longitude: p.lng,
          type: p.category,
          category: p.osmKey.split('=')[0],
          address: addressOf(w, { road: p.address ?? undefined }),
        }),
      });
    }

    // OSM often maps a place twice (node and building): look beyond `limit`,
    // but only as far as removed duplicates leave room.
    const top = candidates.sort((a, b) => b.rank - a.rank).slice(0, limit * 3);
    const kept: LocatedResult[] = [];
    for (let i = 0; i < top.length && kept.length < limit; i += limit) {
      const chunk = top.slice(i, i + limit);
      const where = await this.whereAll(chunk.map((c) => [c.lng, c.lat]));
      chunk.forEach((c, k) => {
        const result = c.build(where[k]);
        const located = {
          lng: c.lng,
          lat: c.lat,
          label: normalizeQuery(result.displayName),
          result,
        };
        if (!kept.some((other) => isSamePlace(other, located))) {
          kept.push(located);
        }
      });
    }
    return kept.slice(0, limit).map((k) => k.result);
  }

  async reverse(
    latitude: number,
    longitude: number,
    options: GeocodingReverseOptions = {},
  ): Promise<GeocodingResult | null> {
    const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)`;

    const [street, poi, [where]] = await Promise.all([
      this.prisma.$queryRaw<{ name: string; roadClass: string }[]>(Prisma.sql`
        SELECT s.name, s."roadClass"
          FROM streets s
          JOIN countries c ON c.id = s."countryId" AND c.status = 'READY'
         WHERE s.geom && ST_Expand(${point}, 0.001)
           AND ST_DWithin(s.geom::geography, ${point}::geography, ${REVERSE_STREET_METERS})
         ORDER BY ST_Distance(s.geom::geography, ${point}::geography)
         LIMIT 1`),
      (options.zoom ?? 0) >= REVERSE_POI_ZOOM
        ? this.prisma.$queryRaw<
            { name: string; osmKey: string | null; address: string | null }[]
          >(Prisma.sql`
            SELECT p.name, p."osmKey", p.address
              FROM places p
              JOIN countries c ON c.id = p."countryId" AND c.status = 'READY'
             WHERE ST_DWithin(p.location, ${point}::geography, ${REVERSE_POI_METERS})
             ORDER BY ST_Distance(p.location, ${point}::geography)
             LIMIT 1`)
        : Promise.resolve([]),
      this.whereAll([[longitude, latitude]]),
    ]);

    const base = { latitude, longitude };
    if (poi[0]) {
      const osmKey = poi[0].osmKey ?? 'place=yes';
      return {
        ...base,
        displayName: label(poi[0].name, where),
        type: osmKey.split('=')[1],
        category: osmKey.split('=')[0],
        address: addressOf(where, { road: street[0]?.name }),
      };
    }
    if (street[0]) {
      return {
        ...base,
        displayName: label(street[0].name, where),
        type: street[0].roadClass,
        category: 'highway',
        address: addressOf(where, { road: street[0].name }),
      };
    }
    // No street or place nearby: the administrative attachment is still useful.
    if (where.suburb || where.city) {
      return {
        ...base,
        displayName: [where.suburb, where.city].filter(Boolean).join(', '),
        type: where.suburb ? 'suburb' : 'city',
        category: 'place',
        address: addressOf(where, {}),
      };
    }
    return null;
  }

  /**
   * Identifiers of the countries to search. Read first: with their number and
   * their values, PostgreSQL uses the index of the country. From a subquery, a
   * search in Morocco read the matching places of the whole continent.
   */
  private async readyCountries(
    codes: string[] | null = null,
  ): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT c.id FROM countries c
       WHERE c.status = 'READY'
         AND ${codes ? Prisma.sql`upper(c.code) = ANY(${codes.map((c) => c.toUpperCase())})` : Prisma.sql`TRUE`}`);
    return rows.map((r) => r.id);
  }

  // ── Streets ───────────────────────────────────────────────────────────────

  private async streets(
    normalized: string,
    countries: string[],
    bias: GeocodingSearchOptions['bias'],
  ): Promise<StreetRow[]> {
    const dist = distanceSql(bias, Prisma.sql`s.geom`);
    // One row per street name: the point closest to the caller, or else the
    // middle of the longest segment (deterministic).
    return this.prisma.$queryRaw<StreetRow[]>(Prisma.sql`
      SELECT * FROM (
        SELECT DISTINCT ON (lower(name))
               name, "roadClass", "searchText",
               ST_X(pt) AS lng, ST_Y(pt) AS lat,
               similarity("searchText", ${normalized}) AS sim, dist
          FROM (
            SELECT s.id, s.name, s."roadClass", s."nameNormalized" AS "searchText",
                   s."lengthM",
                   ST_LineInterpolatePoint(ST_GeometryN(s.geom, 1), 0.5) AS pt,
                   ${dist} AS dist
              FROM streets s
             WHERE s."countryId" = ANY(${countries})
               AND (${containsAll(normalized, 's."nameNormalized"')}
                    OR s."nameNormalized" % ${normalized})
          ) candidates
         ORDER BY lower(name), dist NULLS LAST, "lengthM" DESC, id
      ) one
      ORDER BY sim DESC, lower(name)
      LIMIT ${CANDIDATES}`);
  }

  // ── Places ────────────────────────────────────────────────────────────────

  private pois(
    normalized: string,
    countries: string[],
    bias: GeocodingSearchOptions['bias'],
  ): Promise<PoiSearchRow[]> {
    const dist = distanceSql(bias, Prisma.sql`p.location::geometry`);
    return nearestFirst(normalized, bias, (around) =>
      this.prisma.$queryRaw<PoiSearchRow[]>(Prisma.sql`
      SELECT ${PLACE_COLUMNS},
             similarity(p."nameNormalized", ${normalized}) AS sim, ${dist} AS dist
        FROM places p
       WHERE p."countryId" = ANY(${countries})
         ${around}
         AND (${containsMost(normalized, 'p."nameNormalized"')}
              OR p."nameNormalized" % ${normalized})
       ORDER BY ${placeOrder(normalized, bias)}, p.id
       LIMIT ${CANDIDATES}`),
    );
  }

  /** "pharmacie": pharmacies, nearest first, even without the word in their name. */
  private poisOfType(
    normalized: string,
    countries: string[],
    bias: GeocodingSearchOptions['bias'],
  ): Promise<PoiSearchRow[]> {
    const type = typeQuery(normalized);
    if (!type) return Promise.resolve([]);
    const dist = distanceSql(bias, Prisma.sql`p.location::geometry`);
    const ofType = Prisma.sql`split_part(p."osmKey", '=', 2) = ANY(${type.categories})`;
    // "hôpital point g", "aéroport bamako sénou", "pharmacie badalabougou":
    // of this category AND matching the remaining tokens against the place
    // name OR its resolved locality / administrative area.
    const named = type.rest.length
      ? Prisma.sql`AND ${mostTokens(type.rest, (t) => {
          const pattern = likePattern(t);
          return Prisma.sql`(p."nameNormalized" LIKE ${pattern}
            OR coalesce(l."nameNormalized", '') LIKE ${pattern}
            OR coalesce(a."nameNormalized", '') LIKE ${pattern})`;
        })}`
      : Prisma.empty;
    return nearestFirst(normalized, bias, (around) =>
      this.prisma.$queryRaw<PoiSearchRow[]>(Prisma.sql`
      SELECT ${PLACE_COLUMNS},
             trim(coalesce(l."nameNormalized", '') || ' ' || coalesce(a."nameNormalized", '')) AS "geoContext",
             similarity(p."nameNormalized", ${normalized}) AS sim, ${dist} AS dist
        FROM ${type.rest.length ? placesNearTokens(type.rest, ofType) : Prisma.sql`places p`}
        LEFT JOIN localities l ON l.id = p."localityId"
        LEFT JOIN admin_area a ON a.id = p."adminAreaId"
       WHERE p."countryId" = ANY(${countries})
         ${around}
         AND ${ofType}
         ${named}
       ORDER BY ${placeOrder(normalized, bias)}, p.name, p.id
       LIMIT ${CANDIDATES}`),
    );
  }

  // ── Address: neighbourhood, city, region, country ─────────────────────────

  /** Where each point is (same order as the input). */
  private async whereAll(points: [number, number][]): Promise<Where[]> {
    const rows = await this.prisma.$queryRaw<
      {
        i: number;
        suburb: string | null;
        city: string | null;
        state: string | null;
        countryCode: string | null;
        countryName: string | null;
      }[]
    >(Prisma.sql`
      SELECT t.i::int AS i,
             (SELECT l.name FROM localities l
               WHERE l.kind IN ('QUARTER', 'SUBURB', 'NEIGHBOURHOOD')
                 AND ((l.boundary IS NOT NULL AND ST_Covers(l.boundary, p.g))
                      OR ST_DWithin(l.center::geography, p.g::geography, 700))
               ORDER BY (l.boundary IS NOT NULL AND ST_Covers(l.boundary, p.g)) DESC,
                        ST_Distance(l.center::geography, p.g::geography)
               LIMIT 1) AS suburb,
             (SELECT a.name FROM admin_area a
               WHERE a.level = 2 AND ST_Covers(a.boundary, p.g) LIMIT 1) AS city,
             (SELECT a.name FROM admin_area a
               WHERE a.level = 1 AND ST_Covers(a.boundary, p.g) LIMIT 1) AS state,
             co.code AS "countryCode",
             co.name AS "countryName"
        FROM unnest(${points.map((p) => p[0])}::float8[],
                    ${points.map((p) => p[1])}::float8[]) WITH ORDINALITY AS t(lng, lat, i)
       CROSS JOIN LATERAL (SELECT ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326) AS g) p
       LEFT JOIN LATERAL (
         SELECT c.code, c.name FROM countries c
          -- The box first: a whole boundary can hold 500,000 points.
          WHERE c.boundary && p.g AND ST_Covers(c.boundary, p.g)
          LIMIT 1
       ) co ON TRUE
       ORDER BY t.i`);
    return points.map((_, idx) => {
      const r = rows.find((row) => row.i === idx + 1);
      return {
        suburb: r?.suburb ?? null,
        city: r?.city ?? null,
        state: r?.state ?? null,
        countryCode: r?.countryCode ?? null,
        countryName: r?.countryName ?? null,
      };
    });
  }
}

const PLACE_COLUMNS = Prisma.sql`
  p.id, p.name,
  coalesce(split_part(p."osmKey", '=', 2), '') AS category,
  coalesce(p."osmKey", 'place=yes') AS "osmKey",
  p.address, p."nameNormalized" AS "nameSearch",
  p.longitude AS lng, p.latitude AS lat`;

/** Same label within 300 m: the same place, mapped twice. */
const SAME_PLACE_METERS = 300;

interface LocatedResult {
  lng: number;
  lat: number;
  /** Normalized display name. */
  label: string;
  result: GeocodingResult;
}

function isSamePlace(a: LocatedResult, b: LocatedResult): boolean {
  return (
    a.label === b.label &&
    metersBetween(a.lat, a.lng, b.lat, b.lng) < SAME_PLACE_METERS
  );
}

/** Equirectangular distance: accurate enough at the scale of 300 m. */
function metersBetween(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = (lat2 - lat1) * 111_320;
  const dLng = (lng2 - lng1) * 111_320 * Math.cos((lat1 * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

function likePattern(token: string): string {
  return `%${escapeLikePattern(token)}%`;
}

/** `col LIKE '%word%'` for every word: "avenue oua" finds "Avenue de l'OUA". */
function containsAll(normalized: string, column: string) {
  const tokens = queryTokens(normalized);
  const col = Prisma.raw(column);
  return Prisma.join(
    (tokens.length > 0 ? tokens : [normalized]).map(
      (t) => Prisma.sql`${col} LIKE ${likePattern(t)}`,
    ),
    ' AND ',
  );
}

/**
 * Places are named loosely ("aéroport bamako sénou" for "Aéroport
 * International … Senou"). With three words or more, one may be missing;
 * ranking (`tokenCoverage`) then puts the most complete first.
 */
function containsMost(normalized: string, column: string) {
  const tokens = queryTokens(normalized);
  if (tokens.length < 3) return containsAll(normalized, column);
  const contains = (t: string) =>
    Prisma.sql`${Prisma.raw(column)} LIKE ${likePattern(t)}`;
  // The count alone cannot use the trigram index and would read the table.
  return Prisma.sql`(${Prisma.join(unavoidable(tokens).map(contains), ' OR ')})
    AND ${mostTokens(tokens, contains)}`;
}

/** Every token matches, or all but one from two tokens up. */
function mostTokens(
  tokens: string[],
  matches: (token: string) => Prisma.Sql,
): Prisma.Sql {
  if (tokens.length === 1) return matches(tokens[0]);
  const hits = Prisma.join(
    tokens.map((t) => Prisma.sql`(${matches(t)})::int`),
    ' + ',
  );
  return Prisma.sql`(${hits}) >= ${tokens.length - 1}`;
}

/**
 * Since one token at most may be missing, a match holds at least one of any
 * two. The longest are the rarest, so they leave the fewest rows to check.
 */
function unavoidable(tokens: string[]): string[] {
  return [...tokens].sort((a, b) => b.length - a.length).slice(0, 2);
}

/**
 * The places, as `p`, that carry one of the `unavoidable` tokens in their own
 * name or in that of their locality or area. Each branch reads an index; the
 * same test written after the joins would go through every place of the type.
 */
function placesNearTokens(tokens: string[], filter: Prisma.Sql): Prisma.Sql {
  const patterns = unavoidable(tokens).map(likePattern);
  const named = (column: string) =>
    Prisma.sql`${Prisma.raw(column)} LIKE ANY(${patterns})`;
  return Prisma.sql`(
      SELECT p.id FROM places p
       WHERE ${named('p."nameNormalized"')} AND ${filter}
      UNION
      SELECT p.id FROM localities l JOIN places p ON p."localityId" = l.id
       WHERE ${named('l."nameNormalized"')} AND ${filter}
      UNION
      SELECT p.id FROM admin_area a JOIN places p ON p."adminAreaId" = a.id
       WHERE ${named('a."nameNormalized"')} AND ${filter}
    ) near
    JOIN places p ON p.id = near.id`;
}

function distanceSql(
  bias: GeocodingSearchOptions['bias'],
  geometry: Prisma.Sql,
) {
  return bias
    ? Prisma.sql`ST_Distance(${geometry}::geography, ${pointOf(bias)})`
    : Prisma.sql`NULL::float8`;
}

/**
 * For a type alone ("hotel"), the nearest places: by name, those called exactly
 * "Hotel" in other countries would take the room of the hotels around.
 */
function placeOrder(
  normalized: string,
  bias: GeocodingSearchOptions['bias'],
): Prisma.Sql {
  return bias && isTypeAlone(normalized)
    ? Prisma.sql`p.location <-> ${pointOf(bias)}, sim DESC`
    : Prisma.sql`sim DESC, dist NULLS LAST`;
}

/**
 * Same places as one search of the whole continent, which is only made when
 * there are too few around: it would compare the distance of every school.
 */
async function nearestFirst(
  normalized: string,
  bias: GeocodingSearchOptions['bias'],
  find: (around: Prisma.Sql) => Promise<PoiSearchRow[]>,
): Promise<PoiSearchRow[]> {
  if (bias && isTypeAlone(normalized)) {
    const near = await find(
      Prisma.sql`AND ST_DWithin(p.location, ${pointOf(bias)}, ${NEAREST_METERS})`,
    );
    if (near.length === CANDIDATES) return near;
  }
  return find(Prisma.empty);
}

function isTypeAlone(normalized: string): boolean {
  return typeQuery(normalized)?.rest.length === 0;
}

function pointOf({ longitude, latitude }: LatLng): Prisma.Sql {
  return Prisma.sql`ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography`;
}

/** "Rue 14, Hamdallaye, Bamako": the name, then where it is, without repeats. */
function label(name: string, where: Where): string {
  const parts = [name, where.suburb, where.city];
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(part);
  }
  return kept.join(', ');
}

function addressOf(where: Where, extra: { road?: string }): GeocodingAddress {
  return {
    ...(extra.road ? { road: extra.road } : {}),
    ...(where.suburb ? { suburb: where.suburb } : {}),
    ...(where.city ? { city: where.city } : {}),
    ...(where.state ? { state: where.state } : {}),
    ...(where.countryName ? { country: where.countryName } : {}),
    ...(where.countryCode
      ? { countryCode: where.countryCode.toLowerCase() }
      : {}),
  };
}
