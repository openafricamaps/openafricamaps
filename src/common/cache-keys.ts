/**
 * Motifs de cache invalidés par toute écriture touchant un lieu.
 *
 * Ces quatre familles dérivent d'une liste de lieux : changer un lieu peut en
 * changer le contenu ou l'ordre, donc elles tombent ensemble. Les entrées
 * `oam:places:detail:*` en sont volontairement absentes — elles sont
 * supprimées nominativement pour le seul lieu modifié, alors que balayer tout
 * le préfixe emporterait celles des 24 000 autres, les plus coûteuses à
 * reconstruire (TTL 30 min contre 5 min pour les listes).
 *
 * À passer en bloc à `RedisService.delByPatterns()`, qui les traite en UN seul
 * balayage. Quatre appels séparés à `delByPattern` parcouraient quatre fois le
 * keyspace pour une seule écriture.
 */
export const PLACE_LIST_CACHE_PATTERNS = [
  'oam:places:nearby:*',
  'oam:places:search:*',
  'oam:places:list:*',
  'oam:places:map-pins:*',
] as const satisfies readonly string[];

/** Public API families holding places, invalidated by any write to `places`. */
export const PLACE_WRITE_CACHE_PATTERNS = [
  'oam:public:places:*',
  'oam:public:geocode:*',
] as const satisfies readonly string[];

/** Cache families invalidated after a country import or re-import completes. */
export const COUNTRY_IMPORT_CACHE_PATTERNS = [
  ...PLACE_WRITE_CACHE_PATTERNS,
  'oam:public:countries',
  'oam:places:*',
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
