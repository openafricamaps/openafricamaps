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
