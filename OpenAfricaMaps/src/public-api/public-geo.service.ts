import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import type { LatLng } from './coordinates';
import {
  findArea,
  listAreas,
  type AreaListParams,
} from './geo/admin-areas.query';
import { loadPublicCountries } from './geo/country-catalog.query';
import {
  forwardGeocode,
  type ForwardGeocodeParams,
} from './geo/forward-geocode.query';
import { findLocality, listLocalities } from './geo/localities.query';
import type { LocalityListParams } from './geo/locality-filters';
import { reverseGeocode } from './geo/reverse-geocode.query';
import type { GeofenceDto } from './dto/geofence.dto';
import { geofence } from './geo/geofence.query';
import { timeZoneAt } from './geo/time-zone';
import { PublicApiError, PublicErrorCode } from './public-api.errors';
import { countryTimezoneAt } from './routing/departure-timezone';
import type { InstructionLanguage } from './routing/instruction-phrases';
import type {
  PublicArea,
  PublicCountry,
} from './serializers/geography.serializer';
import type { PublicLocality } from './serializers/locality.serializer';

/**
 * Référentiel géographique public : pays, aires administratives, localités,
 * géocodage direct et inverse. Les requêtes vivent dans `geo/`.
 *
 * Le modèle sous-jacent est générique par construction : `AdminArea` porte un
 * `level` aligné sur ADM1-ADM4 et un `localType` par ligne, et les libellés de
 * niveaux vivent dans `AdminLevelLabel`. Un client affiche donc « Région » au
 * Mali et « Département » au Bénin sans une ligne de code spécifique.
 */

const GEO_CACHE_TTL = 3600;

@Injectable()
export class PublicGeoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Pays exposés. `HIDDEN` n'apparaît jamais publiquement. */
  async listCountries(): Promise<PublicCountry[]> {
    return this.redis.remember('oam:public:countries', GEO_CACHE_TTL, () =>
      loadPublicCountries(this.prisma),
    );
  }

  async findCountry(iso2: string): Promise<PublicCountry> {
    const countries = await this.listCountries();
    const found = countries.find(
      (c) => c.code.toLowerCase() === iso2.toLowerCase(),
    );
    if (!found) {
      throw PublicApiError.notFound(
        `Aucun pays couvert ne correspond au code « ${iso2} ». Consultez /v1/regions/countries.`,
      );
    }
    return found;
  }

  listAreas(params: AreaListParams): Promise<PublicArea[]> {
    return listAreas(this.prisma, params);
  }

  findArea(
    idOrSlug: string,
  ): Promise<PublicArea & { breadcrumb: PublicArea[] }> {
    return findArea(this.prisma, idOrSlug);
  }

  listLocalities(params: LocalityListParams): Promise<PublicLocality[]> {
    return listLocalities(this.prisma, params);
  }

  findLocality(id: string, withGeometry: boolean): Promise<PublicLocality> {
    return findLocality(this.prisma, id, withGeometry);
  }

  /** Point vers aire la plus profonde et localité la plus spécifique. */
  reverseGeocode(point: LatLng, language?: InstructionLanguage) {
    return reverseGeocode(this.prisma, point, language);
  }

  /** Zones that contain each point. */
  geofence(request: GeofenceDto) {
    return geofence(this.prisma, request);
  }

  async timeZone(point: LatLng, time: Date, language: InstructionLanguage) {
    const country = await countryTimezoneAt(this.prisma, point);
    if (!country?.timezone) {
      throw PublicApiError.unprocessable(
        PublicErrorCode.LOCATION_NOT_COVERED,
        'Ce point ne se trouve dans aucun pays actuellement couvert par OpenAfricaMaps.',
      );
    }
    return {
      ...timeZoneAt(country.timezone, time, language),
      country: { code: country.code, name: country.name },
    };
  }

  /** Recherche d'un nom de lieu géographique dans `geo_names`. */
  forwardGeocode(params: ForwardGeocodeParams) {
    return forwardGeocode(this.prisma, params);
  }
}
