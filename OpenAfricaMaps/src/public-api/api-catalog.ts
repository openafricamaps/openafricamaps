/**
 * The products of the platform, by family. This is the only list of names and
 * addresses: `GET /v1`, the OpenAPI page and the documentation all follow it.
 * `api-catalog.spec.ts` checks it against the routes.
 */
export const API = {
  mapTiles: 'Map Tiles API',
  staticMaps: 'Static Maps API',
  offlineMaps: 'Offline Maps API',
  directions: 'Directions API',
  navigation: 'Navigation API',
  distanceMatrix: 'Distance Matrix API',
  routeOptimization: 'Route Optimization API',
  isochrone: 'Isochrone API',
  roads: 'Roads API',
  places: 'Places API',
  geocoding: 'Geocoding API',
  addressValidation: 'Address Validation API',
  boundaries: 'Boundaries API',
  geofencing: 'Geofencing API',
  timeZone: 'Time Zone API',
  service: 'Service',
} as const;

export interface ApiProduct {
  readonly name: string;
  readonly summary: string;
  /** Name of each resource → address, with an example of its main parameters. */
  readonly resources: Readonly<Record<string, string>>;
}

export interface ApiFamily {
  readonly name: string;
  readonly summary: string;
  readonly apis: readonly ApiProduct[];
}

export const API_FAMILIES: readonly ApiFamily[] = [
  {
    name: 'Maps',
    summary: 'Show the map',
    apis: [
      {
        name: API.mapTiles,
        summary: 'Vector tiles and MapLibre styles, light and dark',
        resources: {
          mapStyles: '/v1/maps/styles',
          mapStyle: '/v1/maps/styles/{id}?lang=fr',
          mapsMetadata: '/v1/maps/metadata',
          basemapTiles: '/v1/maps/tiles/basemap/{z}/{x}/{y}.pbf',
          basemapPmtiles: '/v1/maps/tiles/basemap.pmtiles',
          adminTiles: '/v1/maps/tiles/admin/{z}/{x}/{y}.pbf',
        },
      },
      {
        name: API.staticMaps,
        summary: 'A map as an image, with markers and a path',
        resources: {
          staticMap:
            '/v1/maps/static?center=12.6392,-8.0028&zoom=13&size=600x400',
        },
      },
      {
        name: API.offlineMaps,
        summary: 'Map and search files to download',
        resources: { offlinePacks: '/v1/maps/offline/packs' },
      },
    ],
  },
  {
    name: 'Routes',
    summary: 'Get from one place to another',
    apis: [
      {
        name: API.directions,
        summary: 'Route, distance and travel time',
        resources: {
          directions:
            '/v1/routes/directions?from=lat,lng&to=lat,lng&mode=motorcycle',
          eta: '/v1/routes/eta?from=lat,lng&to=lat,lng',
        },
      },
      {
        name: API.navigation,
        summary: 'Turn-by-turn instructions to show and to say',
        resources: {
          navigation: '/v1/routes/navigation?from=lat,lng&to=lat,lng',
        },
      },
      {
        name: API.distanceMatrix,
        summary: 'Travel times between many points',
        resources: { matrix: '/v1/routes/matrix?origins=lat,lng;lat,lng' },
      },
      {
        name: API.routeOptimization,
        summary: 'Best order of the stops, for one driver or for several',
        resources: {
          optimize: '/v1/routes/optimize?waypoints=lat,lng;lat,lng;lat,lng',
          optimizeFleet: '/v1/routes/optimize/fleet',
        },
      },
      {
        name: API.isochrone,
        summary: 'Area reachable in a given time',
        resources: {
          isochrone: '/v1/routes/isochrone?center=lat,lng&contours=5,10,15',
        },
      },
      {
        name: API.roads,
        summary: 'GPS track snapped to the roads, nearest road',
        resources: {
          mapMatching: '/v1/routes/map-matching?path=lat,lng;lat,lng',
          nearest: '/v1/routes/nearest?at=lat,lng',
        },
      },
    ],
  },
  {
    name: 'Places',
    summary: 'Find a place or an address',
    apis: [
      {
        name: API.places,
        summary: 'Places by category, name or area, and search suggestions',
        resources: {
          places: '/v1/places',
          place: '/v1/places/{id}',
          categories: '/v1/places/categories',
          search: '/v1/places/search?q=',
          autocomplete: '/v1/places/autocomplete?q=',
          placesAlongRoute: '/v1/places/along-route',
          placesAggregate: '/v1/places/aggregate',
        },
      },
      {
        name: API.geocoding,
        summary:
          'Address to position and back, one by one or in batches, and Plus Codes',
        resources: {
          geocode: '/v1/places/geocode?q=',
          geocodeBatch: '/v1/places/geocode/batch',
          reverseGeocode: '/v1/places/geocode/reverse?at=lat,lng',
          reverseGeocodeBatch: '/v1/places/geocode/reverse/batch',
          plusCodes: '/v1/places/plus-codes?at=lat,lng',
        },
      },
      {
        name: API.addressValidation,
        summary: 'Check a written address and propose a clean version',
        resources: {
          addressValidation: '/v1/places/address-validation?address=',
        },
      },
    ],
  },
  {
    name: 'Regions',
    summary: 'Know the territory',
    apis: [
      {
        name: API.boundaries,
        summary: 'Countries, administrative areas, towns and neighbourhoods',
        resources: {
          countries: '/v1/regions/countries',
          country: '/v1/regions/countries/{iso2}',
          areas: '/v1/regions/countries/{iso2}/areas',
          area: '/v1/regions/areas/{id}',
          localities: '/v1/regions/localities',
          locality: '/v1/regions/localities/{id}',
        },
      },
      {
        name: API.geofencing,
        summary: 'Tell which delivery zones contain a point',
        resources: { geofence: '/v1/regions/geofence' },
      },
      {
        name: API.timeZone,
        summary: 'Time zone and local time of a place',
        resources: { timeZone: '/v1/regions/timezone?at=lat,lng' },
      },
    ],
  },
];

/** Every address by name, as `GET /v1` lists them. */
export const PUBLIC_API_RESOURCES: Readonly<Record<string, string>> =
  Object.fromEntries([
    ...API_FAMILIES.flatMap(({ apis }) =>
      apis.flatMap(({ resources }) => Object.entries(resources)),
    ),
    ['capabilities', '/v1/capabilities'],
    ['docs', '/v1/docs'],
  ]);
