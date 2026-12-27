import * as ts from 'typescript';
import type * as Sdk from '../../sdks/sdk/src';
import type { OfflinePackMeta } from '../geo-ops/offline/offline-pack.builder';
import type { AddressValidationService } from '../public-api/addresses/address-validation.service';
import type { GeofencePointResult } from '../public-api/geo/geofence.query';
import type { TimeZoneInfo } from '../public-api/geo/time-zone';
import type { PUBLIC_API_FEATURES } from '../public-api/controllers/root-capabilities';
import type { GeoMatch } from '../public-api/geocoding/geo-match.types';
import type { GeoSearchService } from '../public-api/geocoding/geo-search.service';
import type { reverseGeocode } from '../public-api/geo/reverse-geocode.query';
import type { AttributionEntry } from '../public-api/interceptors/envelope.interceptor';
import type { PlaceAggregate } from '../public-api/places/place-aggregate.query';
import type * as Operations from '../public-api/routing/routing-operations.types';
import type { FleetResult } from '../public-api/routing/fleet/fleet.service';
import type { RouteManeuver } from '../public-api/routing/route-maneuver.types';
import type * as Routing from '../public-api/routing/routing.types';
import type { PublicCategory } from '../public-api/serializers/category.serializer';
import type * as Geography from '../public-api/serializers/geography.serializer';
import type { PublicLocality } from '../public-api/serializers/locality.serializer';
import type { PublicPlace } from '../public-api/serializers/place.serializer';

/** The SDK types describe what the server sends, field for field. */

/** Identical types: an optional field missing on one side is a difference. */
type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Flat<T> = { [K in keyof T]: T[K] };
/** `modeFallback` is moved from the result to `meta`. */
type Served<T> = Flat<Omit<T, 'modeFallback'>>;

/** Without the mark that `LngLat` carries in the types of the SDK only. */
type Unmarked<T> = T extends readonly [number, number]
  ? [number, number]
  : T extends readonly (infer Item)[]
    ? Unmarked<Item>[]
    : T extends object
      ? { [K in keyof T]: Unmarked<T[K]> }
      : T;
/** Whether TypeScript refuses these pairs where the latitude comes first. */
type Refused<Pairs> = Pairs extends readonly Sdk.CoordinateInput[]
  ? false
  : true;

/** Checked by the compiler; an outdated entry is an error on its line. */
export const SAME_TYPES: {
  place: Same<Sdk.PlaceItem, PublicPlace>;
  category: Same<Sdk.Category, PublicCategory>;
  country: Same<Sdk.Country, Geography.PublicCountry>;
  area: Same<Sdk.Area, Geography.PublicArea>;
  // PostGIS also returns plain polygons, which the server type does not say.
  locality: Same<
    Flat<Omit<Sdk.Locality, 'boundary'>>,
    Flat<Omit<PublicLocality, 'boundary'>>
  >;
  geocode: Same<Sdk.GeocodeResultItem, GeoMatch>;
  reverse: Same<
    Flat<Omit<Sdk.ReverseGeocodeResult, 'address'>>,
    Flat<Awaited<ReturnType<typeof reverseGeocode>>>
  >;
  street: Same<
    Sdk.StreetAddress | null,
    Awaited<ReturnType<GeoSearchService['streetDetail']>>
  >;
  aggregate: Same<Sdk.PlacesAggregateResult, PlaceAggregate>;
  attribution: Same<Sdk.Attribution, AttributionEntry>;
  mode: Same<Sdk.TransportMode, Routing.TransportMode>;
  avoid: Same<Sdk.AvoidFeature, Routing.AvoidFeature>;
  modeFallback: Same<Sdk.ModeFallback, Routing.ModeFallback>;
  maneuver: Same<
    Flat<Omit<Sdk.RouteManeuver, 'instruction' | 'voiceInstruction'>>,
    Flat<RouteManeuver>
  >;
  matrix: Same<
    Flat<Omit<Sdk.MatrixResult, 'mode' | 'origins' | 'destinations'>>,
    Served<Operations.MatrixResult>
  >;
  mapMatch: Same<
    Unmarked<Sdk.MapMatchResult>,
    Unmarked<Served<Operations.MapMatchResult>>
  >;
  optimizeStops: Same<
    Sdk.OptimizeResult['waypoints'],
    Operations.OptimizeResult['waypoints']
  >;
  fleet: Same<Unmarked<Sdk.FleetResult>, Unmarked<Served<FleetResult>>>;
  nearest: Same<Flat<Sdk.NearestResult>, Served<Operations.NearestResult>>;
  offlinePack: Same<
    Flat<Omit<Sdk.OfflinePack, 'downloadUrl' | 'searchUrl'>>,
    Flat<OfflinePackMeta>
  >;
  address: Same<
    Flat<Omit<Sdk.AddressValidationResult, 'place'>>,
    Flat<
      Omit<Awaited<ReturnType<AddressValidationService['validate']>>, 'place'>
    >
  >;
  geofence: Same<Sdk.GeofenceResult, GeofencePointResult>;
  timeZone: Same<Flat<Omit<Sdk.TimeZoneResult, 'country'>>, Flat<TimeZoneInfo>>;
  features: Same<Sdk.ApiFeature, keyof typeof PUBLIC_API_FEATURES>;
  routePairs: Refused<Sdk.Route['geometry']['coordinates']>;
  matchedPairs: Refused<Sdk.MapMatchResult['geometry']['coordinates']>;
  tourPairs: Refused<NonNullable<Sdk.FleetTour['geometry']>['coordinates']>;
  isochronePairs: Refused<
    NonNullable<Sdk.IsochroneFeature['geometry']>['coordinates'][number]
  >;
  ownPairs: Same<Refused<Array<[number, number]>>, false>;
} = {
  place: true,
  category: true,
  country: true,
  area: true,
  locality: true,
  geocode: true,
  reverse: true,
  street: true,
  aggregate: true,
  attribution: true,
  mode: true,
  avoid: true,
  modeFallback: true,
  maneuver: true,
  matrix: true,
  mapMatch: true,
  optimizeStops: true,
  fleet: true,
  nearest: true,
  offlinePack: true,
  address: true,
  geofence: true,
  timeZone: true,
  features: true,
  routePairs: true,
  matchedPairs: true,
  tourPairs: true,
  isochronePairs: true,
  ownPairs: true,
};

describe('SDK types', () => {
  // Jest runs without type checking, so the comparison above is compiled here;
  // slow on a busy machine.
  it('describes the answers with the types of the server', () => {
    const root = ts.sys.getCurrentDirectory();
    const { config } = ts.readConfigFile(`${root}/tsconfig.json`, (file) =>
      ts.sys.readFile(file),
    ) as { config: unknown };
    const { options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
    const program = ts.createProgram([__filename], {
      ...options,
      noEmit: true,
      incremental: false,
      tsBuildInfoFile: undefined,
    });
    const errors = program
      .getSemanticDiagnostics(program.getSourceFile(__filename))
      .map(
        (d) =>
          `line ${d.file!.getLineAndCharacterOfPosition(d.start!).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`,
      );
    expect(errors).toEqual([]);
  }, 120_000);
});
