import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PLACE_WRITE_CACHE_PATTERNS } from '../../common/cache-keys';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { upsertPlaceBatch } from '../../sync/places/place-batch-upsert';
import { resolveGeoBatch } from '../../sync/places/place-geo-batch';
import type { PreparedPlace } from '../../sync/places/prepared-place';
import { categoryIdsBySlug } from '../engines/places/place-batch.writer';

export interface CustomPlaceInput {
  externalId: string;
  name: string;
  latitude: number;
  longitude: number;
  categorySlug?: string;
  address?: string;
  phone?: string;
  website?: string;
  openingHours?: string;
  tags?: Record<string, string>;
}

const MAX_CUSTOM_BATCH = 500;

/**
 * BYO Data ("Bring Your Own Places"): allows operators to ingest and remove
 * proprietary warehouses, pickup points, agents or merchants into `places`
 * under `source = 'CUSTOM'`, resolved automatically to countries/areas/localities
 * and preserved across OSM re-imports.
 */
@Injectable()
export class CustomPlacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async listCustomPlaces(filters?: {
    country?: string;
    q?: string;
    category?: string;
    limit?: number;
  }) {
    const limit = Math.min(500, Math.max(1, filters?.limit ?? 200));
    const q = filters?.q?.trim();
    const countryCode = filters?.country?.trim().toUpperCase();
    const categorySlug = filters?.category?.trim();

    const rows = await this.prisma.place.findMany({
      where: {
        source: 'CUSTOM',
        ...(countryCode ? { country: { code: countryCode } } : {}),
        ...(categorySlug ? { category: { slug: categorySlug } } : {}),
        ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
      },
      include: {
        country: { select: { code: true, name: true } },
        category: { select: { slug: true, name: true } },
      },
      orderBy: { syncedAt: 'desc' },
      take: limit,
    });

    return rows.map((p) => ({
      id: p.id,
      externalId: p.id.startsWith('custom:')
        ? p.id.slice('custom:'.length)
        : p.id,
      name: p.name,
      countryCode: p.country.code,
      categorySlug: p.category?.slug ?? null,
      categoryName: p.category?.name ?? null,
      latitude: p.latitude,
      longitude: p.longitude,
      address: p.address,
      phone: p.phone,
      website: p.website,
      openingHours: p.openingHours,
      tags: p.tags,
      syncedAt: p.syncedAt.toISOString(),
    }));
  }

  async upsertBatch(
    countryCode: string,
    items: CustomPlaceInput[],
  ): Promise<{ inserted: number; updated: number; outside: number }> {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestException('`items` must be a non-empty array.');
    }
    if (items.length > MAX_CUSTOM_BATCH) {
      throw new BadRequestException(
        `\`items\` is limited to ${MAX_CUSTOM_BATCH} entries per request.`,
      );
    }

    const country = await this.prisma.country.findFirst({
      where: { code: countryCode.trim().toUpperCase() },
      select: { id: true },
    });
    if (!country) {
      throw new NotFoundException(`Country "${countryCode}" is not installed.`);
    }

    const categories = await categoryIdsBySlug(this.prisma);
    const prepared: PreparedPlace[] = items.map((item, idx) => {
      const extId = item?.externalId?.trim();
      const name = item?.name?.trim();
      const lat = Number(item?.latitude);
      const lng = Number(item?.longitude);
      if (
        !extId ||
        !name ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        throw new BadRequestException(
          `Invalid custom place at index ${idx}: externalId, name, latitude and longitude are required.`,
        );
      }

      return {
        id: extId.startsWith('custom:') ? extId : `custom:${extId}`,
        name,
        categorySlug: item.categorySlug?.trim() || 'boutique-kiosque',
        osmKey: `custom=${item.categorySlug?.trim() || 'custom'}`,
        latitude: lat,
        longitude: lng,
        address: item.address?.trim() || null,
        phone: item.phone?.trim() || null,
        website: item.website?.trim() || null,
        openingHours: item.openingHours?.trim() || null,
        tags: item.tags ?? {},
      };
    });

    const geo = await resolveGeoBatch(this.prisma, prepared);
    const written = await upsertPlaceBatch(this.prisma, {
      places: prepared,
      geo,
      categoryIds: prepared.map((p) => categories.get(p.categorySlug) ?? null),
      countryId: country.id,
      syncedAt: new Date(),
      source: 'CUSTOM',
    });
    await this.redis.delByPatterns(PLACE_WRITE_CACHE_PATTERNS);
    return written;
  }

  async deleteByExternalId(externalId: string): Promise<{ deleted: number }> {
    const clean = externalId.trim();
    if (!clean) {
      throw new BadRequestException('externalId is required.');
    }
    const id = clean.startsWith('custom:') ? clean : `custom:${clean}`;
    const res = await this.prisma.place.deleteMany({
      where: { id, source: 'CUSTOM' },
    });
    if (res.count === 0) {
      throw new NotFoundException(`Custom place "${clean}" was not found.`);
    }
    await this.redis.delByPatterns(PLACE_WRITE_CACHE_PATTERNS);
    return { deleted: res.count };
  }
}
