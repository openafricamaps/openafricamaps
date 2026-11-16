import { VECTOR_SOURCE } from '../style-constants';
import {
  REALISTIC_ROAD_CLASSES,
  type RealisticRoadOptions,
} from './road-classes';
import { scaled, zoomInterp } from './zoom-expressions';

/** Marquage fin : liserés de voie et passages piétons. */
export function roadMarkingLayers(options: RealisticRoadOptions): unknown[] {
  const layers: unknown[] = [];

  // ─── 4. LISERÉS DE VOIE — blancs, décalés du centre, zoom élevé ───────────
  //
  // OpenMapTiles n'expose PAS de comptage de voies exploitable de façon fiable
  // sur l'ensemble du réseau : on ne prétend donc pas rendre un nombre de
  // voies exact. Ce sont deux traits stylistiques, posés de part et d'autre de
  // l'axe sur les seules classes structurantes — l'effet visuel « plusieurs
  // voies » recherché, honnêtement présenté comme tel plutôt que comme une
  // donnée cartographique précise.
  for (const cls of REALISTIC_ROAD_CLASSES.filter((c) => c.laneLines)) {
    for (const side of [-1, 1]) {
      layers.push({
        id: `road-lanes-${cls.classes[0]}-${side < 0 ? 'l' : 'r'}`,
        type: 'line',
        source: VECTOR_SOURCE,
        'source-layer': 'transportation',
        minzoom: options.laneLineMinzoom,
        filter: ['match', ['get', 'class'], cls.classes, true, false],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            options.laneLineMinzoom,
            0.4,
            options.laneLineMinzoom + 1,
            0.8,
          ],
          'line-dasharray': [2, 3],
          'line-opacity': 0.85,
          // Le signe est cuit DANS les bornes de l'interpolation, jamais
          // appliqué APRÈS via un `*` : la spec MapLibre interdit qu'une
          // expression `zoom` figure ailleurs qu'au premier niveau d'un
          // `interpolate`/`step` — l'envelopper dans un opérateur, même aussi
          // simple qu'une multiplication, est une erreur de validation, pas
          // une simplicité de style.
          'line-offset': zoomInterp(scaled(cls.fillWidth, 0.32 * side)),
        },
      });
    }
  }
  // ─── 5. PASSAGES PIÉTONS — nécessite un sprite non fourni, voir le
  // commentaire de tête de cette section. Filtre conforme au schéma
  // OpenMapTiles courant : les traversées piétonnes sont taguées
  // `class: 'path', subclass: 'crossing'`.
  layers.push({
    id: 'road-crosswalks',
    type: 'line',
    source: VECTOR_SOURCE,
    'source-layer': 'transportation',
    minzoom: options.crosswalkMinzoom,
    filter: [
      'all',
      ['==', ['get', 'class'], 'path'],
      ['==', ['get', 'subclass'], 'crossing'],
    ],
    layout: { 'line-cap': 'butt' },
    paint: {
      // Un pointillé blanc épais fait un repli honnête en l'absence du
      // sprite : le passage reste visible, même sans le motif zébré voulu.
      'line-color': '#ffffff',
      'line-width': 3,
      'line-dasharray': [1, 1.2],
      'line-opacity': 0.9,
      // Une fois `MAPS_SPRITE_URL` pointé vers un sprite portant cette image,
      // ajouter `'line-pattern': 'crosswalk-stripes'` au-dessus de cette
      // couche (ou dans une couche sœur) bascule sur le motif zébré réel.
    },
  });

  return layers;
}
