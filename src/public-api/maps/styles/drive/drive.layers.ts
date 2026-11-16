import { driveBaseLayers } from './base.layers';
import { driveBoundariesLayers } from './boundaries.layers';
import { driveBuildingsLayers } from './buildings.layers';
import { driveLabelsLayers } from './labels.layers';
import { driveRouteLayers } from './route.layers';

/**
 * Vue de conduite façon AutoNavi/Amap : chaussée en relief, décor plat et
 * discret, itinéraire actif intégré au style.
 *
 * ─── CE QU'UN `style.json` PEUT FAIRE, ET CE QU'IL NE PEUT PAS ──────────────
 *
 * `pitch`, `bearing` et `zoom` ci-dessous ne sont que la vue INITIALE — celle
 * qu'un client obtient s'il ne fixe rien d'autre. Suivre le cap réel du
 * véhicule au fil de la conduite et décaler le centre vers le bas de l'écran
 * sont des comportements D'IMAGE PAR IMAGE qu'aucun style statique ne peut
 * exprimer : ça n'existe dans aucune clé du format MapLibre. Ce projet les a
 * déjà, ailleurs, dans le code qui PILOTE la carte, pas dans celui qui la
 * DÉCRIT :
 *
 *   - cap suivi              → lib/nav-camera.ts (`shouldRetargetBearing`,
 *                               `stepBearingToward`) — jamais recopié tel
 *                               quel, amorti pour ne pas suivre le bruit GPS ;
 *   - centre vers le bas     → `getNavCameraPadding()` dans MapComponent.tsx,
 *                               qui pousse `padding.top` d'une fraction de la
 *                               hauteur d'écran, posé via `map.easeTo({padding})`.
 *
 * Un style qui prétendrait faire ça lui-même mentirait sur ce qu'il est.
 *
 * ─── AUCUNE EXTRUSION ────────────────────────────────────────────────────────
 *
 * Le relief perçu vient du seul `pitch` de la caméra. Aucune couche
 * `fill-extrusion` ici, nulle part : c'est le poste de coût GPU le plus lourd
 * d'un style MapLibre, et la demande explicite est de ne pas le payer.
 *
 * ─── L'ITINÉRAIRE ACTIF, CETTE FOIS INTÉGRÉ AU STYLE ────────────────────────
 *
 * Contrairement à `realistic`, cette vue N'A DE SENS QU'EN NAVIGATION : une
 * source `route` (GeoJSON, vide par défaut) et ses trois couches (halo, liseré,
 * ligne) sont posées ici. Un client alimente la source via
 * `map.getSource('route').setData(...)` — c'est exactement le motif déjà
 * utilisé dans les clients web (`if (map.getSource('route'))
 * setData(...) else addSource(...)`), donc compatible sans modification.
 */
export function driveLayers(): unknown[] {
  return [
    ...driveBaseLayers(),
    ...driveBuildingsLayers(),
    ...driveRouteLayers(),
    ...driveBoundariesLayers(),
    ...driveLabelsLayers(),
  ];
}
