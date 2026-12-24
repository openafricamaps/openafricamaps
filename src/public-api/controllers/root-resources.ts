/**
 * The first thing a developer sees of the API (`GET /v1`). An endpoint
 * missing here does not exist for them: every public route belongs here the
 * day it ships. `root-resources.spec.ts` checks the list against the routes.
 */
export const PUBLIC_API_RESOURCES = {
  places: '/v1/places',
  placesAlongRoute: '/v1/places/along-route',
  placesAggregate: '/v1/places/aggregate',
  place: '/v1/places/{id}',
  categories: '/v1/places/categories',
  countries: '/v1/countries',
  areas: '/v1/countries/{iso2}/areas',
  localities: '/v1/localities',
  geocode: '/v1/geocode?q=',
  geocodeBatch: '/v1/geocode/batch',
  autocomplete: '/v1/geocode/autocomplete?q=',
  reverseGeocode: '/v1/geocode/reverse?at=lat,lng',
  reverseGeocodeBatch: '/v1/geocode/reverse/batch',
  search: '/v1/search?q=',
  directions: '/v1/directions?from=lat,lng&to=lat,lng&mode=motorcycle',
  navigation: '/v1/navigation?from=lat,lng&to=lat,lng',
  eta: '/v1/eta?from=lat,lng&to=lat,lng',
  matrix: '/v1/matrix?origins=lat,lng;lat,lng',
  mapMatching: '/v1/map-matching?path=lat,lng;lat,lng',
  optimize: '/v1/optimize?waypoints=lat,lng;lat,lng;lat,lng',
  nearest: '/v1/nearest?at=lat,lng',
  isochrone: '/v1/isochrone?center=lat,lng&contours=5,10,15',
  mapStyles: '/v1/maps/styles',
  mapStyle: '/v1/maps/styles/{id}?lang=fr',
  staticMap: '/v1/maps/static?center=12.6392,-8.0028&zoom=13&size=600x400',
  mapsMetadata: '/v1/maps/metadata',
  basemapTiles: '/v1/tiles/basemap/{z}/{x}/{y}.pbf',
  basemapPmtiles: '/v1/tiles/basemap.pmtiles',
  adminTiles: '/v1/tiles/admin/{z}/{x}/{y}.pbf',
  offlinePacks: '/v1/offline/packs',
  capabilities: '/v1/capabilities',
  docs: '/v1/docs',
} as const;
