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
  listPlacesByProximity,
  listPlacesByFilters,
} from './places/place-search.query';
import type { PlaceQuery, PlacePage } from './places/place-query.types';

export type { PlaceQuery, PlacePage } from './places/place-query.types';

const CACHE_TTL_SECONDS = 120;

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
    return query.near
      ? listPlacesByProximity(this.prisma, query)
      : listPlacesByFilters(this.prisma, query);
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
