import { Body, Controller, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicApiEndpoint } from '../../decorators/public-endpoint.decorator';
import { RateLimitCost } from '../../decorators/rate-limit-cost.decorator';
import { EndpointScope } from '../../decorators/endpoint-scope.decorator';
import { GeoSearchService } from '../../geocoding/geo-search.service';
import { normalizeLimit } from '../../pagination';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { PublicGeoService } from '../../public-geo.service';

const MAX_BATCH_ITEMS = 100;
const CONCURRENCY = 5;

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runWorker(),
  );
  await Promise.all(workers);
  return results;
}

@ApiTags('Public · Geocoding')
@Controller('geocode')
@PublicApiEndpoint()
@EndpointScope('geocode')
export class GeocodeBatchController {
  constructor(
    private readonly search: GeoSearchService,
    private readonly geo: PublicGeoService,
  ) {}

  @Post('batch')
  @RateLimitCost(10)
  @ApiOperation({
    summary: 'Batch forward geocoding (up to 100 queries)',
    description:
      'Geocodes up to 100 queries in one call with bounded concurrency (5).',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['items'],
      properties: {
        items: {
          type: 'array',
          maxItems: MAX_BATCH_ITEMS,
          items: {
            type: 'object',
            required: ['q'],
            properties: {
              q: { type: 'string', example: 'Badalabougou' },
              country: { type: 'string', example: 'ml' },
              lang: { type: 'string', example: 'fr' },
              limit: { type: 'number', example: 3 },
            },
          },
        },
      },
    },
  })
  async batchForward(
    @Body()
    body: {
      items?: Array<{
        q?: string;
        country?: string;
        lang?: string;
        at?: { latitude?: number; longitude?: number };
        limit?: number;
      }>;
    },
  ) {
    const items = body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        '`items` must be a non-empty array.',
        'items',
      );
    }
    if (items.length > MAX_BATCH_ITEMS) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `\`items\` is limited to ${MAX_BATCH_ITEMS} entries per batch.`,
        'items',
      );
    }

    const data = await mapWithConcurrency(
      items,
      CONCURRENCY,
      async (item, index) => {
        const q = item?.q?.trim();
        if (!q) {
          return { index, ok: false, error: 'Missing `q` parameter.' };
        }
        try {
          const bias =
            item.at &&
            Number.isFinite(Number(item.at.latitude)) &&
            Number.isFinite(Number(item.at.longitude))
              ? {
                  latitude: Number(item.at.latitude),
                  longitude: Number(item.at.longitude),
                }
              : null;
          const results = await this.search.geocode({
            query: q,
            countryCode: item.country,
            lang: item.lang,
            bias,
            limit: normalizeLimit(
              item.limit !== undefined ? String(item.limit) : '3',
            ),
          });
          return { index, ok: true, results };
        } catch (error) {
          return {
            index,
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      },
    );

    const succeeded = data.filter((d) => d.ok).length;
    return {
      data,
      meta: { total: data.length, succeeded, failed: data.length - succeeded },
    };
  }

  @Post('reverse/batch')
  @RateLimitCost(10)
  @ApiOperation({
    summary: 'Batch reverse geocoding (up to 100 coordinates)',
    description:
      'Reverse geocodes up to 100 coordinates in one call with bounded concurrency (5).',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['points'],
      properties: {
        points: {
          type: 'array',
          maxItems: MAX_BATCH_ITEMS,
          items: {
            type: 'object',
            required: ['latitude', 'longitude'],
            properties: {
              latitude: { type: 'number', example: 12.6392 },
              longitude: { type: 'number', example: -8.0028 },
              detail: { type: 'string', example: 'address' },
            },
          },
        },
      },
    },
  })
  async batchReverse(
    @Body()
    body: {
      points?: Array<{
        latitude?: number;
        longitude?: number;
        detail?: string;
      }>;
    },
  ) {
    const points = body?.points;
    if (!Array.isArray(points) || points.length === 0) {
      throw PublicApiError.badRequest(
        PublicErrorCode.MISSING_PARAMETER,
        '`points` must be a non-empty array.',
        'points',
      );
    }
    if (points.length > MAX_BATCH_ITEMS) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `\`points\` is limited to ${MAX_BATCH_ITEMS} entries per batch.`,
        'points',
      );
    }

    const data = await mapWithConcurrency(
      points,
      CONCURRENCY,
      async (pt, index) => {
        const lat = Number(pt?.latitude);
        const lng = Number(pt?.longitude);
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          return { index, ok: false, error: 'Invalid latitude/longitude.' };
        }
        try {
          const base = await this.geo.reverseGeocode({
            latitude: lat,
            longitude: lng,
          });
          if (pt?.detail === 'address') {
            const address = await this.search.streetDetail({
              latitude: lat,
              longitude: lng,
            });
            return { index, ok: true, result: { ...base, address } };
          }
          return { index, ok: true, result: base };
        } catch (error) {
          return {
            index,
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      },
    );

    const succeeded = data.filter((d) => d.ok).length;
    return {
      data,
      meta: { total: data.length, succeeded, failed: data.length - succeeded },
    };
  }
}
