import { layersFor } from './map-styles';
import {
  addRouteSources,
  vectorSource,
  type MapSourceConfig,
} from './map-sources';
import type { MapStyleId } from './styles/map-style-catalog';

const CENTER = [-8.0028, 12.6392];

/** Caméra initiale d'un style bâti depuis un gabarit. */
const TEMPLATE_CAMERA: Partial<
  Record<MapStyleId, { zoom: number; pitch: number }>
> = {
  realistic: { zoom: 17, pitch: 58 },
  drive: { zoom: 18, pitch: 60 },
};

/**
 * Style depuis un gabarit `assets/styles/` : sources remplacées par celles de
 * la configuration (Martin, imagerie, itinéraire), polices et sprite posés.
 *
 * ⚠️ Ces gabarits visent le schéma OpenMapTiles (`water/transportation/…`),
 * pas le schéma Martin historique (`roads/waterways/…`) : seules les couches dont le
 * `source-layer` coïncide s'affichent. Les styles seront réécrits sur OpenMapTiles (phase 5 de la refonte).
 */
export function styleFromTemplate(
  id: MapStyleId,
  template: Record<string, unknown>,
  config: MapSourceConfig,
): Record<string, unknown> {
  const cloned = JSON.parse(JSON.stringify(template)) as Record<
    string,
    unknown
  >;
  const sources = (cloned.sources || {}) as Record<string, unknown>;
  sources.openmaptiles = vectorSource(config);

  // Imagery sources of a template are dropped: no imagery is bundled.
  delete sources.satellite;
  delete sources['esri-satellite'];
  // `ne2_shaded` (relief mondial) n'a plus de source : la couche éventuelle
  // n'affiche rien plutôt que de faire échouer MapLibre.
  delete sources.ne2_shaded;
  addRouteSources(id, sources);

  cloned.sources = sources;
  if (config.glyphsUrl) cloned.glyphs = config.glyphsUrl;
  else delete cloned.glyphs;
  if (config.spriteUrl) cloned.sprite = config.spriteUrl;
  else delete cloned.sprite;
  cloned.center = CENTER;
  const camera = TEMPLATE_CAMERA[id] ?? { zoom: 14, pitch: 0 };
  cloned.zoom = camera.zoom;
  cloned.pitch = camera.pitch;
  cloned.bearing = 0;
  return cloned;
}

/** Style composé dynamiquement (aucun gabarit trouvé). */
export function dynamicStyle(
  id: MapStyleId,
  config: MapSourceConfig,
): Record<string, unknown> {
  const sources: Record<string, unknown> = {
    openmaptiles: vectorSource(config),
  };
  addRouteSources(id, sources);

  return {
    version: 8,
    name: `OpenAfricaMaps ${id}`,
    center: CENTER,
    zoom: id === 'drive' ? 18 : 12,
    pitch: id === 'drive' ? 60 : 0,
    bearing: 0,
    ...(config.glyphsUrl ? { glyphs: config.glyphsUrl } : {}),
    ...(config.spriteUrl ? { sprite: config.spriteUrl } : {}),
    sources,
    layers: layersFor(id),
  };
}
