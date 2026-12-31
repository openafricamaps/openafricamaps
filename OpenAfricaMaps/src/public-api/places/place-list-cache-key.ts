import { createHash } from 'node:crypto';
import { boundSearchQuery } from '../../common/utils/sql-like.util';
import { chosenTag } from '../../settings/runtime-settings';
import type { PlaceQuery } from './place-query.types';

/**
 * Tout ce qui change la réponse, et rien d'autre. `near` est arrondi à ~1 m :
 * deux relevés GPS bruités d'un même endroit partagent leur résultat.
 * Condensé, car le texte vient de l'appelant et peut être long.
 */
export function placeListCacheKey(query: PlaceQuery): string {
  const parts = [
    query.countryCode?.toLowerCase(),
    query.areaId,
    query.localityId,
    query.categorySlug,
    query.source,
    boundSearchQuery(query.query ?? '').toLowerCase(),
    query.near &&
      `${query.near.latitude.toFixed(5)},${query.near.longitude.toFixed(5)}`,
    query.radiusMeters ??
      (query.near ? chosenTag('OAM_DEFAULT_RADIUS_METERS') : null),
    query.bbox && [
      query.bbox.west,
      query.bbox.south,
      query.bbox.east,
      query.bbox.north,
    ],
    query.openNow === true,
    query.limit,
    query.cursor,
  ].map((part) => part ?? null);
  const digest = createHash('sha1').update(JSON.stringify(parts)).digest('hex');
  return `oam:public:places:list:${digest}`;
}
