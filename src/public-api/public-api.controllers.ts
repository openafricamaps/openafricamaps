import { PublicPlacesController } from './controllers/places.controller';
import { CountriesController } from './controllers/geo/countries.controller';
import { AreasController } from './controllers/geo/areas.controller';
import { LocalitiesController } from './controllers/geo/localities.controller';
import { GeocodeForwardController } from './controllers/geocode/forward.controller';
import { GeocodeAutocompleteController } from './controllers/geocode/autocomplete.controller';
import { GeocodeReverseController } from './controllers/geocode/reverse.controller';
import { GeocodeBatchController } from './controllers/geocode/batch.controller';
import { PublicDirectionsController } from './controllers/directions.controller';
import { PublicSearchController } from './controllers/search.controller';
import { PublicMapsController } from './controllers/maps.controller';
import { PublicTilesController } from './controllers/tiles.controller';
import { PublicEtaController } from './controllers/routing/eta.controller';
import { PublicMatrixController } from './controllers/routing/matrix.controller';
import { PublicMapMatchingController } from './controllers/routing/map-matching.controller';
import { PublicNavigationController } from './controllers/routing/navigation.controller';
import { PublicOptimizeController } from './controllers/routing/optimize.controller';
import { PublicNearestController } from './controllers/routing/nearest.controller';
import { PublicIsochroneController } from './controllers/isochrone.controller';
import { PublicOfflineController } from './controllers/offline.controller';
import { PublicTransitController } from './controllers/transit.controller';
import { PublicElevationController } from './controllers/elevation.controller';
import { PublicStreetViewController } from './controllers/street-view.controller';
import { PublicGeofencesController } from './controllers/tracking/geofences.controller';
import { PublicTrackingController } from './controllers/tracking/tracking.controller';
import { PublicRootController } from './controllers/root.controller';

/** Every controller served under `/v1`, in registration order. */
export const PUBLIC_API_CONTROLLERS = [
  PublicRootController,
  PublicPlacesController,
  CountriesController,
  AreasController,
  LocalitiesController,
  GeocodeForwardController,
  GeocodeAutocompleteController,
  GeocodeReverseController,
  GeocodeBatchController,
  PublicSearchController,
  PublicMapsController,
  PublicTilesController,
  PublicDirectionsController,
  PublicEtaController,
  PublicMatrixController,
  PublicMapMatchingController,
  PublicNavigationController,
  PublicOptimizeController,
  PublicNearestController,
  PublicIsochroneController,
  PublicOfflineController,
  PublicTransitController,
  PublicElevationController,
  PublicStreetViewController,
  PublicGeofencesController,
  PublicTrackingController,
] as const;
