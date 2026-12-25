import { AddressValidationService } from './addresses/address-validation.service';
import { RateLimitService } from './rate-limit.service';
import { PublicPlacesService } from './public-places.service';
import { PublicGeoService } from './public-geo.service';
import { GeocodingService } from './geocoding/geocoding.service';
import { BasemapReader } from './maps/basemap.reader';
import { MapsService } from './maps/maps.service';
import { OfflinePacksService } from './offline/offline-packs.service';
import { GeoSearchService } from './geocoding/geo-search.service';
import { LocalGeocodingProvider } from './geocoding/local/local.provider';
import { ApiKeyGuard } from './guards/api-key.guard';
import { EnvelopeInterceptor } from './interceptors/envelope.interceptor';
import { PublicExceptionFilter } from './filters/public-exception.filter';

export const PUBLIC_API_PROVIDERS = [
  RateLimitService,
  PublicPlacesService,
  PublicGeoService,
  GeocodingService,
  MapsService,
  BasemapReader,
  OfflinePacksService,
  GeoSearchService,
  LocalGeocodingProvider,
  AddressValidationService,
  ApiKeyGuard,
  EnvelopeInterceptor,
  PublicExceptionFilter,
] as const;

export const PUBLIC_API_EXPORTS = [RateLimitService] as const;
