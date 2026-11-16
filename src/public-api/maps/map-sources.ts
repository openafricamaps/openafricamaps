import type { MapStyleId } from './styles/map-style-catalog';
import { needsRouteSource } from './map-styles';

export const ATTRIBUTION = {
  martin: '© OpenStreetMap contributors',
};

/**
 * Les couches du fond de carte, telles que `docker/martin/config.yaml` les
 * nomme. Le réseau routier vient du graphe (`segments`, schéma `graph`) et
 * non plus de `roads` ; `nodes` (éditeur) n'entre pas dans la carte publique.
 */
const MARTIN_BASE_MAP_LAYERS = [
  'segments',
  'waterways',
  'water_bodies',
  'green_areas',
  'admin_area',
];

/** Adresses des tuiles, de l'imagerie, des polices et du sprite (variables d'environnement). */
export interface MapSourceConfig {
  martinUrl: string;
  glyphsUrl?: string;
  spriteUrl?: string;
}

/**
 * Glyphs/sprite : AUCUN défaut externe. Martin ne sert ni polices ni icônes ;
 * l'API sert les siennes (`assets/maps`, voir `reachableFrom`). Les variables
 * `MAPS_GLYPHS_URL` / `MAPS_SPRITE_URL` ne servent plus qu'à les remplacer.
 */
export function mapSourceConfigFromEnv(): MapSourceConfig {
  return {
    martinUrl: (
      process.env.MARTIN_URL?.trim() || 'http://localhost:3300'
    ).replace(/\/+$/, ''),
    glyphsUrl: process.env.MAPS_GLYPHS_URL?.trim() || undefined,
    spriteUrl: process.env.MAPS_SPRITE_URL?.trim() || undefined,
  };
}

/** Où le serveur sert ses polices et son sprite (voir `serveMapAssets`). */
const GLYPHS_PATH = '/static/maps/fonts/{fontstack}/{range}.pbf';
const SPRITE_PATH = '/static/maps/sprites/oam/sprite';

/**
 * Les tuiles, les polices et les icônes sont chargées par le CLIENT, pas par
 * l'API : ce qu'on lui donne doit s'adresser à une machine qu'il atteint.
 *
 * - Un `MARTIN_URL` en `localhost` pointerait le téléphone lui-même et la carte
 *   resterait blanche : en boucle locale, on réutilise l'hôte par lequel le
 *   client a joint l'API (`Host`), avec le port de Martin. Un `MARTIN_URL`
 *   explicite (domaine, IP) n'est jamais touché.
 * - Les polices et le sprite, s'ils ne sont pas réglés (`MAPS_GLYPHS_URL`,
 *   `MAPS_SPRITE_URL`), sont ceux que sert cette API elle-même, à la même
 *   adresse : plus aucune dépendance à un service tiers pour les noms de rues.
 *
 * Sans hôte connu (appel interne, tests), rien n'est réécrit ni ajouté : un
 * style sans `glyphs` ni `sprite` reste valide, seuls noms et icônes manquent.
 */
export function reachableFrom(
  config: MapSourceConfig,
  requestHost?: string,
  proto?: string,
): MapSourceConfig {
  if (!requestHost) return config;
  let client: URL;
  try {
    // `x-forwarded-proto` peut être une liste (« https,http ») : le premier.
    const scheme = (proto?.split(',')[0].trim() || 'http').replace(/:$/, '');
    client = new URL(`${scheme}://${requestHost}`);
  } catch {
    return config;
  }

  let martinUrl = config.martinUrl;
  try {
    const martin = new URL(config.martinUrl);
    if (['localhost', '127.0.0.1', '[::1]'].includes(martin.hostname)) {
      martin.hostname = client.hostname;
      martinUrl = martin.origin;
    }
  } catch {
    // MARTIN_URL illisible : on le laisse tel quel.
  }

  return {
    ...config,
    martinUrl,
    glyphsUrl: config.glyphsUrl ?? `${client.origin}${GLYPHS_PATH}`,
    spriteUrl: config.spriteUrl ?? `${client.origin}${SPRITE_PATH}`,
  };
}

/** Gabarit `{z}/{x}/{y}` de la source composite Martin — toutes les couches de la Base Map en une tuile. */
export function martinTilesUrl(config: MapSourceConfig): string {
  return `${config.martinUrl}/${MARTIN_BASE_MAP_LAYERS.join(',')}/{z}/{x}/{y}`;
}

export function vectorSource(config: MapSourceConfig) {
  return {
    type: 'vector' as const,
    tiles: [martinTilesUrl(config)],
    maxzoom: 14,
    attribution: ATTRIBUTION.martin,
  };
}

/** Sources GeoJSON vides `route` / `route-alt`, alimentées par le client. */
export function addRouteSources(
  id: MapStyleId,
  sources: Record<string, unknown>,
) {
  if (!needsRouteSource(id)) return;
  sources.route = {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  };
  sources['route-alt'] = {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  };
}
