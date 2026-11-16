import { VECTOR_SOURCE } from '../style-constants';
import { REALISTIC_ROAD_CLASSES } from './road-classes';
import { zoomInterp } from './zoom-expressions';

/** Chaussée : casings, remplissages, marquage axial. */
export function roadSurfaceLayers(): unknown[] {
  const layers: unknown[] = [];

  // ─── 1. CASINGS — tous d'abord, du plus large au plus étroit ─────────────
  //
  // Poser CHAQUE casing avant CHAQUE remplissage (plutôt que casing+fill classe
  // par classe) est ce qui donne le relief à une intersection : une rue locale
  // qui rejoint une avenue doit passer SOUS le bord de l'avenue, jamais par
  //-dessus. Intercaler casing/fill par classe romprait cette règle aux
  // jonctions entre deux classes différentes.
  for (const cls of REALISTIC_ROAD_CLASSES) {
    layers.push({
      id: `road-casing-${cls.classes[0]}`,
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'transportation',
      minzoom: cls.minzoom,
      filter: ['match', ['get', 'class'], cls.classes, true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': cls.casing,
        'line-width': zoomInterp(cls.casingWidth),
      },
    });
  }
  // ─── 2. REMPLISSAGES — le goudron lui-même ────────────────────────────────
  for (const cls of REALISTIC_ROAD_CLASSES) {
    layers.push({
      id: `road-fill-${cls.classes[0]}`,
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'transportation',
      minzoom: cls.minzoom,
      filter: ['match', ['get', 'class'], cls.classes, true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': cls.fill,
        'line-width': zoomInterp(cls.fillWidth),
      },
    });
  }
  // ─── 3. MARQUAGE AXIAL — tirets jaunes, routes à double sens seulement ────
  //
  // `oneway != 1` est la condition qui compte : dans OpenMapTiles, oneway vaut
  // l'entier 1 (jamais le booléen true). Une chaussée à sens unique n'a pas de
  // trafic opposé à séparer.
  for (const cls of REALISTIC_ROAD_CLASSES.filter((c) => c.centerLine)) {
    layers.push({
      id: `road-centerline-${cls.classes[0]}`,
      type: 'line',
      source: VECTOR_SOURCE,
      'source-layer': 'transportation',
      minzoom: 15,
      filter: [
        'all',
        ['match', ['get', 'class'], cls.classes, true, false],
        ['!=', ['get', 'oneway'], 1],
      ],
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': '#f59e0b',
        'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.6, 18, 1.6],
        'line-dasharray': [4, 3],
      },
    });
  }

  return layers;
}
