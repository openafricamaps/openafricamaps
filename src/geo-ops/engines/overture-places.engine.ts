import { Injectable, Logger } from '@nestjs/common';
import { PLACE_WRITE_CACHE_PATTERNS } from '../../common/cache-keys';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { readFeatures, type OsmiumFeature } from '../../sync/pbf/features';
import {
  deleteStalePlaces,
  upsertPlaceBatch,
} from '../../sync/places/place-batch-upsert';
import { resolveGeoBatch } from '../../sync/places/place-geo-batch';
import { type PreparedPlace } from '../../sync/places/prepared-place';
import { categoryIdsBySlug, categoryIdsOf } from './places/place-batch.writer';
import { mapOvertureCategory } from './overture-category-map';

const BATCH_SIZE = 300;
const DEDUPE_RADIUS_METERS = 50;
const DEDUPE_MIN_SIMILARITY = 0.6;

export interface OvertureImportResult {
  processed: number;
  created: number;
  updated: number;
  deduped: number;
  skipped: number;
}

/**
 * Streams Overture Maps Places (GeoJSON / GeoJSONSeq) into `places` with
 * `source = 'OVERTURE'` (`id = 'ov:<id>'`). Skips items that already match an
 * existing OSM place within 50 m and >= 0.6 normalized name similarity so OSM
 * data always keeps priority without duplicates. An OSM place without a
 * category is a transit stop: "Pharmacie Da" must not hide the real pharmacy.
 */
@Injectable()
export class OverturePlacesEngine {
  private readonly logger = new Logger(OverturePlacesEngine.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async importFile(
    countryId: string,
    filePath: string,
  ): Promise<OvertureImportResult> {
    const runStartedAt = new Date();
    const categories = await categoryIdsBySlug(this.prisma);
    const knownSlugs = new Set(categories.keys());

    const stats: OvertureImportResult = {
      processed: 0,
      created: 0,
      updated: 0,
      deduped: 0,
      skipped: 0,
    };

    let batch: PreparedPlace[] = [];
    for await (const feature of readFeatures(filePath)) {
      stats.processed += 1;
      const prepared = prepareOvertureFeature(feature, knownSlugs);
      if (!prepared) {
        stats.skipped += 1;
        continue;
      }
      batch.push(prepared);
      if (batch.length >= BATCH_SIZE) {
        await this.flushBatch(
          countryId,
          batch,
          categories,
          runStartedAt,
          stats,
        );
        batch = [];
      }
    }
    if (batch.length > 0) {
      await this.flushBatch(countryId, batch, categories, runStartedAt, stats);
    }

    await deleteStalePlaces(this.prisma, countryId, runStartedAt, 'OVERTURE');
    await this.redis.delByPatterns(PLACE_WRITE_CACHE_PATTERNS);
    this.logger.log(
      `Overture import finished for ${countryId}: ${stats.created} created, ${stats.updated} updated, ${stats.deduped} deduped against OSM, ${stats.skipped} skipped.`,
    );
    return stats;
  }

  private async flushBatch(
    countryId: string,
    batch: PreparedPlace[],
    categories: Map<string, string>,
    syncedAt: Date,
    stats: OvertureImportResult,
  ): Promise<void> {
    const twins = await this.indexesWithOsmTwin(countryId, batch);
    const unique = batch.filter((_, i) => !twins.has(i));
    stats.deduped += twins.size;
    if (unique.length === 0) return;

    const geo = await resolveGeoBatch(this.prisma, unique);
    const written = await upsertPlaceBatch(this.prisma, {
      places: unique,
      geo,
      categoryIds: categoryIdsOf(unique, categories),
      countryId,
      syncedAt,
      source: 'OVERTURE',
    });
    stats.created += written.inserted;
    stats.updated += written.updated;
    stats.skipped += written.outside;
  }

  /** Batch positions already mapped in OSM, resolved in one query for the whole batch. */
  private async indexesWithOsmTwin(
    countryId: string,
    batch: PreparedPlace[],
  ): Promise<Set<number>> {
    const rows = await this.prisma.$queryRaw<Array<{ i: number }>>`
      SELECT (t.i - 1)::int AS i
        FROM unnest(
               ${batch.map((p) => p.longitude)}::float8[],
               ${batch.map((p) => p.latitude)}::float8[],
               ${batch.map((p) => p.name)}::text[]
             ) WITH ORDINALITY AS t(lng, lat, name, i)
       WHERE EXISTS (
               SELECT 1
                 FROM places p
                WHERE p."countryId" = ${countryId}
                  AND p.source = 'OSM'
                  AND p."categoryId" IS NOT NULL
                  AND ST_DWithin(
                        p.location,
                        ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326)::geography,
                        ${DEDUPE_RADIUS_METERS}
                      )
                  AND similarity(p."nameNormalized", lower(immutable_unaccent(t.name))) >= ${DEDUPE_MIN_SIMILARITY}
             )
    `;
    return new Set(rows.map((row) => row.i));
  }
}

interface OvertureProperties {
  id?: string;
  name?: string;
  names?: { primary?: string } | string;
  category?: string;
  categories?: { primary?: string; alternate?: string[] };
  address?: string;
  addresses?: Array<{ freeform?: string; locality?: string }>;
  phone?: string;
  phones?: string[];
  website?: string;
  websites?: string[];
}

export function prepareOvertureFeature(
  feature: OsmiumFeature,
  knownCategories: Set<string>,
): PreparedPlace | null {
  if (!feature?.geometry || feature.geometry.type !== 'Point') return null;
  const coords = feature.geometry.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const props = (feature.properties ?? {}) as OvertureProperties;
  const rawId = String(feature.id || props.id || '').trim();
  if (!rawId) return null;

  const rawName =
    (typeof props.names === 'object' ? props.names?.primary : props.names) ||
    props.name;
  if (!rawName || String(rawName).trim().length < 2) return null;
  const name = String(rawName).trim();

  const primaryCat = props.categories?.primary ?? props.category;
  const categorySlug = mapOvertureCategory(
    primaryCat,
    Array.isArray(props.categories?.alternate)
      ? props.categories.alternate
      : undefined,
  );
  if (!categorySlug || !knownCategories.has(categorySlug)) return null;

  const addressObj = Array.isArray(props.addresses) ? props.addresses[0] : null;
  const address =
    typeof props.address === 'string'
      ? props.address.trim()
      : [addressObj?.freeform, addressObj?.locality]
          .filter(Boolean)
          .join(', ') || null;

  const phone = Array.isArray(props.phones)
    ? String(props.phones[0] ?? '').trim() || null
    : typeof props.phone === 'string'
      ? props.phone.trim() || null
      : null;

  const website = Array.isArray(props.websites)
    ? String(props.websites[0] ?? '').trim() || null
    : typeof props.website === 'string'
      ? props.website.trim() || null
      : null;

  return {
    id: rawId.startsWith('ov:') ? rawId : `ov:${rawId}`,
    name,
    categorySlug,
    osmKey: `overture=${String(primaryCat ?? categorySlug)}`,
    latitude: lat,
    longitude: lng,
    address,
    phone,
    website,
    openingHours: null,
    tags: {
      source: 'overture',
      ...(props.categories?.primary
        ? { overture_category: String(props.categories.primary) }
        : {}),
    },
  };
}
