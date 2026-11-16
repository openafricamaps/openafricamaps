import { driveLayers } from './styles/drive/drive.layers';
import { MAP_STYLES, type MapStyleId } from './styles/map-style-catalog';
import { PALETTES } from './styles/palettes';
import { realisticLayers } from './styles/realistic/realistic.layers';
import { vectorLayers } from './styles/vector/vector.layers';

/**
 * Map styles of OpenAfricaMaps.
 *
 * UNE CARTE MAPLIBRE, C'EST QUATRE CHOSES :
 *
 *   1. un `style.json` — ce fichier décrit les couches, les couleurs, l'ordre
 *   2. des TUILES vectorielles — la donnée géographique découpée en carrés
 *   3. des GLYPHS — les polices, en morceaux, pour les étiquettes
 *   4. un SPRITE — l'atlas d'icônes
 *
 * Seul le premier est produit ici ; les trois autres sont des URL, et c'est
 * précisément ce qui rend l'auto-hébergement possible sans réécriture. Le style
 * est composé à la demande avec les URL de la configuration : passer des
 * serveurs publics à votre propre serveur de tuiles ne change qu'une variable
 * d'environnement.
 *
 * Les couches suivent le schéma OpenMapTiles (servi ici par Martin depuis
 * PostGIS) : tout serveur de tuiles respectant ce schéma convient.
 *
 * Les couches de chaque style vivent dans `styles/<style>/`, découpées par
 * thème (fond, routes, itinéraire, limites, étiquettes) dans l'ordre de rendu.
 */

export function isMapStyleId(value: string): value is MapStyleId {
  return MAP_STYLES.some((style) => style.id === value);
}

/**
 * Vrai pour les styles qui posent leurs propres couches sur une source
 * `route` — `maps.service.ts` doit alors l'ajouter aux `sources` du
 * `style.json`, vide, faute de quoi MapLibre refuserait un style dont une
 * couche référence une source absente.
 */
export function needsRouteSource(_id: MapStyleId): boolean {
  return true;
}

/** Les couches d'un style. Les sources et les URL sont ajoutées par le service. */
export function layersFor(id: MapStyleId): unknown[] {
  if (id === 'realistic') return realisticLayers();
  if (id === 'drive') return driveLayers();
  return vectorLayers(PALETTES[id]);
}
