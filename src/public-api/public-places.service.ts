import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { PUBLIC_PLACE_SELECT } from './serializers/place-select';
import {
  serializePlace,
  type PublicPlace,
} from './serializers/place.serializer';
import { PUBLIC_CATEGORY_SELECT } from './serializers/category.serializer';
import { PublicApiError } from './public-api.errors';
import {
  aggregatePlaces,
  type AggregateZone,
  type PlaceAggregate,
} from './places/place-aggregate.query';
import { placeListCacheKey } from './places/place-list-cache-key';
import {
  listPlacesAlongRoute,
  listPlacesByFilters,
  listPlacesByProximity,
} from './places/place-search.query';
import type {
  AlongRoutePlaceQuery,
  PlacePage,
  PlaceQuery,
} from './places/place-query.types';

export type {
  AlongRoutePlaceQuery,
  PlacePage,
  PlaceQuery,
} from './places/place-query.types';

const CACHE_TTL_SECONDS = 120;

/**
 * Court : `isOpenNow` et le statut d'un pays changent sans passer par un import.
 * Les écritures de lieux, elles, vident ce cache (`PLACE_WRITE_CACHE_PATTERNS`).
 */
const LIST_CACHE_TTL_SECONDS = 60;

/**
 * Lecture publique des lieux.
 *
 * Séparé de PlacesService (interne) à dessein : celui-ci renvoie des entités
 * complètes avec état de modération, indispensables à l'application OpenAfricaMaps et
 * interdites à l'extérieur. Les mutualiser reviendrait à filtrer a posteriori,
 * ce qui laisse toujours passer un champ un jour.
 *
 * Seuls les lieux ACTIFS ET VÉRIFIÉS sont exposés : un lieu en attente de
 * modération n'est pas une donnée publiable. Les fragments de filtre SQL et la
 * mise en forme des pages vivent dans `./places/`.
 */
@Injectable()
export class PublicPlacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async list(query: PlaceQuery): Promise<PlacePage> {
    return this.redis.remember(
      placeListCacheKey(query),
      LIST_CACHE_TTL_SECONDS,
      () => this.loadList(query),
    );
  }

  private async loadList(query: PlaceQuery): Promise<PlacePage> {
    const effective = query.openNow
      ? { ...query, limit: Math.min(query.limit * 3, 150) }
      : query;
    const page = effective.near
      ? await listPlacesByProximity(this.prisma, effective)
      : await listPlacesByFilters(this.prisma, effective);

    if (!query.openNow) return page;
    const openOnly = page.places
      .filter((p) => p.isOpenNow === true)
      .slice(0, query.limit);
    return { places: openOnly, nextCursor: page.nextCursor };
  }

  async listAlongRoute(query: AlongRoutePlaceQuery): Promise<PlacePage> {
    const effective = query.openNow
      ? { ...query, limit: Math.min(query.limit * 3, 150) }
      : query;
    const page = await listPlacesAlongRoute(this.prisma, effective);
    if (!query.openNow) return page;
    return {
      places: page.places
        .filter((p) => p.isOpenNow === true)
        .slice(0, query.limit),
      nextCursor: page.nextCursor,
    };
  }

  aggregate(
    zone: AggregateZone,
    categories?: string[],
  ): Promise<PlaceAggregate> {
    return aggregatePlaces(this.prisma, zone, categories);
  }

  async findOne(id: string): Promise<PublicPlace> {
    const record = await this.prisma.place.findFirst({
      where: { id, country: { status: 'READY' } },
      select: PUBLIC_PLACE_SELECT,
    });

    if (!record) {
      throw PublicApiError.notFound(`No place with id "${id}".`);
    }
    return serializePlace(record);
  }

  async categories() {
    return this.redis.remember('oam:public:categories', CACHE_TTL_SECONDS, () =>
      this.prisma.category.findMany({
        where: { isActive: true },
        select: PUBLIC_CATEGORY_SELECT,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
    );
  }
}
