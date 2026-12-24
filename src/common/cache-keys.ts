/** Public API families holding places, invalidated by any write to `places`. */
export const PLACE_WRITE_CACHE_PATTERNS = [
  'oam:public:places:*',
  'oam:public:geocode:*',
] as const satisfies readonly string[];

/** Cache families invalidated after a country import or re-import completes. */
export const COUNTRY_IMPORT_CACHE_PATTERNS = [
  ...PLACE_WRITE_CACHE_PATTERNS,
  'oam:public:countries',
  'oam:tiles:admin:*',
  'oam:static-map:*',
] as const satisfies readonly string[];

/** Cache families invalidated after an OSRM routing rebuild switches version. */
export const ROUTING_REBUILD_CACHE_PATTERNS = [
  'oam:public:route:*',
  'oam:public:matrix:*',
  'oam:public:isochrone:*',
  'oam:public:optimize:*',
] as const satisfies readonly string[];

/** Cache families invalidated after a new PMTiles basemap switches version. */
export const TILES_BUILD_CACHE_PATTERNS = [
  'oam:static-map:*',
] as const satisfies readonly string[];
