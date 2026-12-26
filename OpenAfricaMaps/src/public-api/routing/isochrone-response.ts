import type { LatLng } from '../coordinates';
import type { IsochroneResult } from './routing-operations.types';
import type { TransportMode } from './routing.types';

/**
 * Une `FeatureCollection` GeoJSON telle quelle sous `data` : c'est le format
 * que MapLibre, Leaflet et QGIS consomment sans adaptation. Elle reste DANS
 * l'enveloppe, comme `boundary` sur les localités — sortir de l'enveloppe est
 * réservé aux formats que des outils tiers vont chercher eux-mêmes,
 * c'est-à-dire aux seuls styles de carte.
 */
export function toIsochroneResponse(
  result: IsochroneResult,
  center: LatLng,
  mode: TransportMode,
  contourMinutes: number[],
) {
  return {
    data: {
      type: 'FeatureCollection',
      features: result.contours.map((contour) => ({
        type: 'Feature',
        properties: {
          minutes: contour.minutes,
          mode: result.mode,
          // Dit explicitement qu'un contour n'a rien pu atteindre, plutôt que
          // de laisser un `geometry: null` s'interpréter comme une panne.
          reachable: contour.reachable,
        },
        geometry: contour.polygon,
      })),
    },
    meta: {
      center,
      mode,
      contours: contourMinutes,
      // L'estimation est dérivée d'un échantillonnage, pas d'un moteur
      // d'isochrone natif. Le taire laisserait croire à une précision qu'elle
      // n'a pas.
      approximate: true,
      engine: result.engine,
      modeFallback: result.modeFallback,
    },
  };
}
