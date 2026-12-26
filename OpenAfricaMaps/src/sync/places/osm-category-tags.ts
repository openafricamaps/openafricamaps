import { DAILY_OSM_TAGS } from './osm-tags-daily';
import { SERVICE_OSM_TAGS } from './osm-tags-services';

/**
 * ─────────────────────────────────────────────────────────────
 * MAPPING DES TAGS OPENSTREETMAP VERS LES 18 CATÉGORIES
 * ─────────────────────────────────────────────────────────────
 */
export const OSM_TO_18_CATEGORIES: Record<string, string> = {
  ...DAILY_OSM_TAGS,
  ...SERVICE_OSM_TAGS,
};
