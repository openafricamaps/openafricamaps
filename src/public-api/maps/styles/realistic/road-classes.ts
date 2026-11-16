/**
 * Couches routières « goudron réaliste », façon navigation automobile
 * (AutoNavi/Amap) : chaussée en relief plutôt que trait plat, marquage au sol.
 *
 * ─── CE QUI EST RÉELLEMENT LIVRÉ, ET CE QUI NE L'EST PAS ────────────────────
 *
 * Casing + remplissage par classe, ligne axiale jaune sur les voies à double
 * sens, liserés de voie blancs au zoom élevé : tout cela n'utilise QUE des
 * champs `class`/`oneway` du schéma OpenMapTiles standard.
 *
 * Passages piétons et flèches de direction, en revanche, référencent des
 * images de sprite (`crosswalk-stripes`, `lane-arrow-straight`) absentes du
 * sprite posé par défaut dans `maps.service.ts` : les couches sont valides
 * mais resteront invisibles tant qu'un sprite portant ces images n'est pas
 * servi via `MAPS_SPRITE_URL`. L'écart est dit ici plutôt que caché.
 *
 * Texture d'asphalte (grain fin) : même limite, même raison — `line-pattern`
 * exige une image de sprite tuilable qui n'existe pas encore.
 */
export interface RealisticRoadClass {
  /** Filtre `class` OpenMapTiles pour cette catégorie. */
  classes: string[];
  fill: string;
  casing: string;
  /** [zoom bas, largeur, zoom haut, largeur] du REMPLISSAGE. */
  fillWidth: [number, number, number, number];
  /** Idem pour le CASING — toujours un peu plus large que le remplissage. */
  casingWidth: [number, number, number, number];
  minzoom: number;
  /** Ligne axiale jaune (routes à double sens) et liserés de voie blancs. */
  centerLine: boolean;
  laneLines: boolean;
}

export const REALISTIC_ROAD_CLASSES: RealisticRoadClass[] = [
  {
    classes: ['motorway'],
    fill: '#0c1522',
    casing: '#060a12',
    fillWidth: [7, 2.0, 20, 102.0],
    casingWidth: [7, 3.2, 20, 103.2],
    minzoom: 5,
    centerLine: false,
    laneLines: true,
  },
  {
    classes: ['trunk', 'primary'],
    fill: '#0e1826',
    casing: '#070b13',
    fillWidth: [7, 1.6, 20, 88.0],
    casingWidth: [7, 2.8, 20, 89.2],
    minzoom: 7,
    centerLine: true,
    laneLines: true,
  },
  {
    classes: ['secondary', 'tertiary'],
    fill: '#121e2e',
    casing: '#080d16',
    fillWidth: [9, 1.4, 20, 72.0],
    casingWidth: [9, 2.6, 20, 73.2],
    minzoom: 9,
    centerLine: true,
    laneLines: false,
  },
  {
    classes: ['minor', 'residential', 'unclassified'],
    fill: '#162436',
    casing: '#0a101a',
    fillWidth: [13, 1.4, 20, 60.0],
    casingWidth: [13, 2.6, 20, 61.2],
    minzoom: 12,
    centerLine: false,
    laneLines: false,
  },
  {
    classes: ['service', 'track'],
    fill: '#1a283b',
    casing: '#0c121c',
    fillWidth: [14, 1.0, 20, 42.0],
    casingWidth: [14, 2.2, 20, 43.2],
    minzoom: 14,
    centerLine: false,
    laneLines: false,
  },
];

export interface RealisticRoadOptions {
  /** Zoom d'apparition des liserés de voie blancs. */
  laneLineMinzoom: number;
  /** Zoom d'apparition des passages piétons. */
  crosswalkMinzoom: number;
}

export const DEFAULT_REALISTIC_ROAD_OPTIONS: RealisticRoadOptions = {
  laneLineMinzoom: 17,
  crosswalkMinzoom: 18,
};
