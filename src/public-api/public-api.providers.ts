import { RateLimitService } from './rate-limit.service';
import { PublicPlacesService } from './public-places.service';
import { PublicGeoService } from './public-geo.service';
import { GeocodingService } from './geocoding/geocoding.service';
import { BasemapReader } from './maps/basemap.reader';
import { MapsService } from './maps/maps.service';
import { SatelliteReader } from './maps/satellite.reader';
import { ElevationService } from './elevation/elevation.service';
import { StreetViewService } from './street-view/street-view.service';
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
  SatelliteReader,
  ElevationService,
  StreetViewService,
  OfflinePacksService,
  GeoSearchService,
  LocalGeocodingProvider,
  ApiKeyGuard,
  EnvelopeInterceptor,
  PublicExceptionFilter,
] as const;

export const PUBLIC_API_EXPORTS = [RateLimitService] as const;
