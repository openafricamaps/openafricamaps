import { Injectable, Optional } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';
import type { LatLng } from '../coordinates.types';
import { haversineMeters } from '../elevation/terrarium';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

export type StreetViewProvider = 'panoramax' | 'mapillary';
export type StreetViewProviderConfig = StreetViewProvider | 'auto' | 'off';

export interface StreetViewImage {
  readonly id: string;
  readonly provider: StreetViewProvider;
  readonly collectionId?: string;
  readonly location: LatLng;
  readonly capturedAt: string | null;
  readonly headingDegrees: number | null;
  readonly isEquirectangular: boolean;
  readonly thumbUrl: string | null;
  readonly imageUrl: string | null;
  readonly distanceMeters: number;
}

const CACHE_TTL_SECONDS = 600;
const FETCH_TIMEOUT_MS = 8_000;

@Injectable()
export class StreetViewService {
  constructor(@Optional() private readonly redis?: RedisService) {}

  configuredMode(): StreetViewProviderConfig {
    const raw = process.env.OAM_STREET_VIEW_PROVIDER?.trim().toLowerCase();
    if (
      raw === 'panoramax' ||
      raw === 'mapillary' ||
      raw === 'auto' ||
      raw === 'off'
    ) {
      return raw;
    }
    return 'panoramax';
  }

  private panoramaxUrl(): string {
    return (
      process.env.OAM_PANORAMAX_URL?.trim().replace(/\/+$/, '') ||
      'https://api.panoramax.xyz/api'
    );
  }

  private mapillaryToken(): string | null {
    const tok = process.env.OAM_MAPILLARY_TOKEN?.trim();
    return tok ? tok : null;
  }

  async nearby(params: {
    at: LatLng;
    radiusMeters: number;
    limit: number;
    heading?: number;
    provider?: StreetViewProvider;
  }): Promise<{ images: StreetViewImage[]; providersUsed: StreetViewProvider[] }> {
    const mode = this.configuredMode();
    if (mode === 'off') {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'Street-level imagery integration is disabled (OAM_STREET_VIEW_PROVIDER=off).',
      );
    }

    const targets = this.resolveProviders(mode, params.provider);
    if (targets.length === 0) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'No street-level imagery provider is configured (e.g. OAM_MAPILLARY_TOKEN missing).',
      );
    }

    const cacheKey = `oam:sv:near:${targets.join('+')}:${params.at.latitude.toFixed(4)}:${params.at.longitude.toFixed(4)}:${params.radiusMeters}:${params.limit}:${params.heading ?? 'x'}`;
    if (this.redis) {
      const cached = await this.redis.get<{
        images: StreetViewImage[];
        providersUsed: StreetViewProvider[];
      }>(cacheKey);
      if (cached) return cached;
    }

    const bbox = radiusToBbox(params.at, params.radiusMeters);
    const settled = await Promise.allSettled(
      targets.map((prov) =>
        prov === 'panoramax'
          ? this.queryPanoramax(bbox, params.at, params.limit * 2)
          : this.queryMapillary(bbox, params.at, params.limit * 2),
      ),
    );

    const allImages: StreetViewImage[] = [];
    const succeededProviders: StreetViewProvider[] = [];
    let lastError: unknown = null;

    settled.forEach((outcome, i) => {
      if (outcome.status === 'fulfilled') {
        succeededProviders.push(targets[i]);
        allImages.push(...outcome.value);
      } else {
        lastError = outcome.reason;
      }
    });

    if (succeededProviders.length === 0 && lastError) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        `Street-level imagery upstream failed: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
      );
    }

    const filtered = allImages
      .filter((img) => img.distanceMeters <= params.radiusMeters)
      .sort((a, b) => {
        const distDiff = a.distanceMeters - b.distanceMeters;
        if (Math.abs(distDiff) > 5 || params.heading === undefined) {
          return distDiff;
        }
        return (
          angularDelta(a.headingDegrees, params.heading) -
          angularDelta(b.headingDegrees, params.heading)
        );
      })
      .slice(0, params.limit);

    const result = { images: filtered, providersUsed: succeededProviders };
    if (this.redis) {
      this.redis.set(cacheKey, result, CACHE_TTL_SECONDS).catch(() => {});
    }
    return result;
  }

  async getImage(
    provider: StreetViewProvider,
    id: string,
    collectionId?: string,
  ): Promise<StreetViewImage> {
    if (this.configuredMode() === 'off') {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'Street-level imagery integration is disabled.',
      );
    }
    if (provider === 'panoramax') {
      const col = collectionId?.trim();
      const url = col
        ? `${this.panoramaxUrl()}/collections/${encodeURIComponent(col)}/items/${encodeURIComponent(id)}`
        : `${this.panoramaxUrl()}/search?ids=${encodeURIComponent(id)}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (res.status === 404) {
        throw PublicApiError.notFound(`Panoramax image "${id}" not found.`);
      }
      if (!res.ok) {
        throw PublicApiError.unavailable(
          PublicErrorCode.TILES_NOT_READY,
          `Panoramax request failed (${res.status}).`,
        );
      }
      const payload = (await res.json()) as Record<string, unknown>;
      const feature =
        'features' in payload && Array.isArray(payload.features)
          ? (payload.features[0] as Record<string, unknown> | undefined)
          : payload;
      if (!feature) {
        throw PublicApiError.notFound(`Panoramax image "${id}" not found.`);
      }
      return parsePanoramaxFeature(feature, null);
    }

    const token = this.mapillaryToken();
    if (!token) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        'OAM_MAPILLARY_TOKEN is not configured.',
      );
    }
    const url = `https://graph.mapillary.com/${encodeURIComponent(id)}?fields=id,captured_at,compass_angle,geometry,is_pano,thumb_256_url,thumb_1024_url,thumb_2048_url`;
    const res = await fetch(url, {
      headers: { Authorization: `OAuth ${token}` },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.status === 404) {
      throw PublicApiError.notFound(`Mapillary image "${id}" not found.`);
    }
    if (!res.ok) {
      throw PublicApiError.unavailable(
        PublicErrorCode.TILES_NOT_READY,
        `Mapillary request failed (${res.status}).`,
      );
    }
    const item = (await res.json()) as Record<string, unknown>;
    return parseMapillaryNode(item, null);
  }

  private resolveProviders(
    mode: Exclude<StreetViewProviderConfig, 'off'>,
    requested?: StreetViewProvider,
  ): StreetViewProvider[] {
    const hasMapillary = Boolean(this.mapillaryToken());
    if (requested === 'panoramax') return ['panoramax'];
    if (requested === 'mapillary') return hasMapillary ? ['mapillary'] : [];
    if (mode === 'panoramax') return ['panoramax'];
    if (mode === 'mapillary') return hasMapillary ? ['mapillary'] : [];
    return hasMapillary ? ['panoramax', 'mapillary'] : ['panoramax'];
  }

  private async queryPanoramax(
    bbox: [number, number, number, number],
    origin: LatLng,
    limit: number,
  ): Promise<StreetViewImage[]> {
    const url = `${this.panoramaxUrl()}/search?bbox=${bbox.join(',')}&limit=${Math.min(50, Math.max(1, limit))}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Panoramax HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      features?: Array<Record<string, unknown>>;
    };
    const features = Array.isArray(body?.features) ? body.features : [];
    return features
      .map((f) => parsePanoramaxFeature(f, origin))
      .filter((img): img is StreetViewImage => img !== null);
  }

  private async queryMapillary(
    bbox: [number, number, number, number],
    origin: LatLng,
    limit: number,
  ): Promise<StreetViewImage[]> {
    const token = this.mapillaryToken();
    if (!token) return [];
    const url = `https://graph.mapillary.com/images?fields=id,captured_at,compass_angle,geometry,is_pano,thumb_256_url,thumb_2048_url&bbox=${bbox.join(',')}&limit=${Math.min(50, Math.max(1, limit))}`;
    const res = await fetch(url, {
      headers: { Authorization: `OAuth ${token}` },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Mapillary HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    const rows = Array.isArray(body?.data) ? body.data : [];
    return rows
      .map((row) => parseMapillaryNode(row, origin))
      .filter((img): img is StreetViewImage => img !== null);
  }
}

function parsePanoramaxFeature(
  f: Record<string, unknown>,
  origin: LatLng | null,
): StreetViewImage {
  const geom = (f.geometry ?? {}) as { coordinates?: [number, number] };
  const coords = Array.isArray(geom.coordinates) ? geom.coordinates : [0, 0];
  const loc: LatLng = {
    latitude: Number(coords[1] ?? 0),
    longitude: Number(coords[0] ?? 0),
  };
  const props = (f.properties ?? {}) as Record<string, unknown>;
  const assets = (f.assets ?? {}) as Record<string, { href?: string }>;
  const rawHeading = props['view:azimuth'];
  const heading =
    typeof rawHeading === 'number' && Number.isFinite(rawHeading)
      ? rawHeading
      : null;
  const projType = String(props['pers:interior_orientation'] ?? props['gpano:ProjectionType'] ?? '');
  return {
    id: String(f.id ?? ''),
    provider: 'panoramax',
    ...(typeof f.collection === 'string' ? { collectionId: f.collection } : {}),
    location: loc,
    capturedAt: typeof props.datetime === 'string' ? props.datetime : null,
    headingDegrees: heading,
    isEquirectangular:
      projType.toLowerCase().includes('equirectangular') ||
      props['semantics']?.toString().includes('360') === true,
    thumbUrl: assets.thumb?.href ?? assets.sd?.href ?? null,
    imageUrl: assets.hd?.href ?? assets.sd?.href ?? assets.visual?.href ?? null,
    distanceMeters: origin ? Math.round(haversineMeters(origin, loc)) : 0,
  };
}

function parseMapillaryNode(
  row: Record<string, unknown>,
  origin: LatLng | null,
): StreetViewImage {
  const geom = (row.geometry ?? {}) as { coordinates?: [number, number] };
  const coords = Array.isArray(geom.coordinates) ? geom.coordinates : [0, 0];
  const loc: LatLng = {
    latitude: Number(coords[1] ?? 0),
    longitude: Number(coords[0] ?? 0),
  };
  const captured = row.captured_at;
  const capturedAt =
    typeof captured === 'number'
      ? new Date(captured).toISOString()
      : typeof captured === 'string'
        ? captured
        : null;
  const heading =
    typeof row.compass_angle === 'number' && Number.isFinite(row.compass_angle)
      ? row.compass_angle
      : null;
  return {
    id: String(row.id ?? ''),
    provider: 'mapillary',
    location: loc,
    capturedAt,
    headingDegrees: heading,
    isEquirectangular: Boolean(row.is_pano),
    thumbUrl:
      typeof row.thumb_256_url === 'string' ? row.thumb_256_url : null,
    imageUrl:
      typeof row.thumb_2048_url === 'string'
        ? row.thumb_2048_url
        : typeof row.thumb_1024_url === 'string'
          ? row.thumb_1024_url
          : null,
    distanceMeters: origin ? Math.round(haversineMeters(origin, loc)) : 0,
  };
}

function radiusToBbox(
  at: LatLng,
  radiusMeters: number,
): [number, number, number, number] {
  const dLat = radiusMeters / 111_320;
  const cosLat = Math.max(0.2, Math.cos((at.latitude * Math.PI) / 180));
  const dLng = radiusMeters / (111_320 * cosLat);
  return [
    Number((at.longitude - dLng).toFixed(6)),
    Number((at.latitude - dLat).toFixed(6)),
    Number((at.longitude + dLng).toFixed(6)),
    Number((at.latitude + dLat).toFixed(6)),
  ];
}

function angularDelta(heading: number | null, target: number): number {
  if (heading === null) return 180;
  const d = Math.abs(heading - target) % 360;
  return d > 180 ? 360 - d : d;
}
