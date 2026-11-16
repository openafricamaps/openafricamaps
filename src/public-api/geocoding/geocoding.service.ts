import { Injectable, Logger } from '@nestjs/common';

import { RedisService } from '../../redis/redis.service';
import { LocalGeocodingProvider } from './local/local.provider';
import {
  geocodingSearchKey,
  geocodingReverseKey,
} from './geocoding-cache-keys';
import type {
  GeocodingProvider,
  GeocodingResult,
  GeocodingReverseOptions,
  GeocodingSearchOptions,
} from './geocoding.types';

/**
 * Geocoding entry point: delegates to the provider and caches results.
 *
 * The only provider searches the installation's own data (streets, places,
 * administrative areas) with no external call. Another engine is a class
 * implementing `GeocodingProvider`; no controller or serializer changes.
 *
 * An address does not move: a generous cache TTL is safe.
 */
const SEARCH_CACHE_TTL_SECONDS =
  Number(process.env.GEOCODING_CACHE_TTL_SECONDS) || 86_400;

@Injectable()
export class GeocodingService {
  private readonly logger = new Logger(GeocodingService.name);
  private readonly provider: GeocodingProvider;

  constructor(
    private readonly redis: RedisService,
    local: LocalGeocodingProvider,
  ) {
    this.provider = local;
  }

  /** Nom du moteur effectif — journaux, diagnostic, champ `meta` des réponses. */
  get engine(): string {
    return this.provider.name;
  }

  async search(
    query: string,
    options: GeocodingSearchOptions = {},
  ): Promise<GeocodingResult[]> {
    const q = query.trim();
    if (!q) return [];

    return this.redis.remember(
      geocodingSearchKey(this.provider.name, q, options),
      SEARCH_CACHE_TTL_SECONDS,
      () => this.provider.search(q, options),
    );
  }

  async reverse(
    latitude: number,
    longitude: number,
    options: GeocodingReverseOptions = {},
  ): Promise<GeocodingResult | null> {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    return this.redis.remember(
      geocodingReverseKey(this.provider.name, latitude, longitude, options),
      SEARCH_CACHE_TTL_SECONDS,
      () => this.provider.reverse(latitude, longitude, options),
    );
  }

  /**
   * Recherche tolérante aux pannes, pour les endroits où l'adresse est un
   * COMPLÉMENT et non le résultat principal.
   *
   * `/search` doit continuer de servir les lieux OpenAfricaMaps quand le moteur externe
   * tombe : une panne chez OpenStreetMap ne doit pas vider une réponse dont
   * l'essentiel vient de notre propre base.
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
