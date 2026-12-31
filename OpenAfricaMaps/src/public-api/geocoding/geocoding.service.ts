import { numberSetting } from '../../settings/number-settings';
import { Injectable, Logger } from '@nestjs/common';

import { RedisService } from '../../redis/redis.service';
import { LocalGeocodingProvider } from './local/local.provider';
import {
  geocodingSearchKey,
  geocodingReverseKey,
} from './geocoding-cache-keys';
import type {
  GeocodingResult,
  GeocodingReverseOptions,
  GeocodingSearchOptions,
} from './geocoding.types';

/** An address does not move: a generous cache TTL is safe. */
const keptSeconds = () => numberSetting('GEOCODING_CACHE_TTL_SECONDS');

/** Address search in the installation's own data, with a cache. */
@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly local: LocalGeocodingProvider,
  ) {}

  async search(
    query: string,
    options: GeocodingSearchOptions = {},
  ): Promise<GeocodingResult[]> {
    const q = query.trim();
    if (!q) return [];

    return this.redis.remember(
      geocodingSearchKey(q, options),
      keptSeconds(),
      () => this.local.search(q, options),
    );
  }

  async reverse(
    latitude: number,
    longitude: number,
    options: GeocodingReverseOptions = {},
  ): Promise<GeocodingResult | null> {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    return this.redis.remember(
      geocodingReverseKey(latitude, longitude, options),
      keptSeconds(),
      () => this.local.reverse(latitude, longitude, options),
    );
  }

  /**
   * Recherche tolérante aux pannes, pour les endroits où l'adresse est un
   * COMPLÉMENT et non le résultat principal.
   *
   * `/search` doit continuer de servir les lieux et les villes quand la
   * recherche de rues échoue.
   */
  async searchOrEmpty(
    query: string,
    options: GeocodingSearchOptions = {},
  ): Promise<GeocodingResult[]> {
    try {
      return await this.search(query, options);
    } catch (error) {
      this.logger.warn(
        `Recherche d'adresses indisponible, réponse dégradée: ${String(error)}`,
      );
      return [];
    }
  }
}
