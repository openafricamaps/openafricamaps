import type {
  IsochroneRequest,
  IsochroneResult,
} from '../routing-operations.types';
import { buildContour } from './isochrone-geometry';
import { isochroneSamples } from './isochrone-samples';
import type { OsrmServiceCall } from './osrm-client';
import { correctedSeconds } from './osrm.config';

/**
 * Zone atteignable en un temps donné — dérivée du service `/table`.
 *
 * OSRM NE SAIT PAS CALCULER UNE ISOCHRONE. Valhalla, si. Plutôt que
 * d'attendre un changement de moteur, on la dérive par ÉCHANTILLONNAGE
 * RADIAL : on tire `BEARINGS` rayons depuis le centre, on pose `RINGS` points
 * sur chacun, et un seul appel `/table` (une source, tous les points en
 * destination) donne la durée réelle par la route jusqu'à chacun. Pour chaque
 * contour, on retient le point le plus éloigné encore dans le budget sur
 * chaque rayon, et ces points forment le polygone.
 *
 * CE QUE CELA VAUT, ET CE QUE CELA NE VAUT PAS
 * Le résultat est une APPROXIMATION : sa finesse est celle de la grille, et
 * il ne creuse pas les enclaves (un lac, une zone sans route à l'intérieur du
 * contour reste dans le polygone). C'est suffisant pour une zone de
 * livraison, un rayon d'intervention ou un filtre de recherche — les usages
 * réels de l'endpoint. Ce ne l'est pas pour un calcul réglementaire.
 *
 * Le jour où un moteur natif arrive, il implémente `isochrone()` à son tour
 * et RIEN ne change côté client : c'est exactement ce que l'abstraction
 * `RoutingProvider` achète.
 *
 * BUDGET DE COORDONNÉES — les serveurs OSRM plafonnent `/table` à 100
 * coordonnées. 16 × 6 = 96 échantillons plus la source tiennent dessous ;
 * augmenter la grille exigerait plusieurs appels, donc un coût multiplié.
 */
export async function osrmIsochrone(
  request: IsochroneRequest,
  callOsrm: OsrmServiceCall,
  engine: string,
): Promise<IsochroneResult> {
  const minutes = [...new Set(request.contourMinutes)].sort((a, b) => a - b);
  const maxMinutes = minutes[minutes.length - 1];
  const samples = isochroneSamples(request.center, request.mode, maxMinutes);

  const all = [request.center, ...samples.map((s) => s.point)];
  const coords = all.map((p) => `${p.longitude},${p.latitude}`).join(';');

  const query = new URLSearchParams({
    sources: '0',
    destinations: samples.map((_, i) => i + 1).join(';'),
    annotations: 'duration,distance',
  });

  const payload = await callOsrm<{
    code?: string;
    durations?: Array<Array<number | null>>;
    distances?: Array<Array<number | null>>;
  }>('table', request.mode, coords, query);

  const durationRow = payload.durations?.[0] ?? [];
  const distanceRow = payload.distances?.[0] ?? [];

  // Même correction de vitesse que les itinéraires et les matrices. Sans
  // elle, une isochrone « 15 minutes » couvrirait une zone qu'aucun véhicule
  // ne parcourt en quinze minutes à Bamako — et contredirait l'ETA du même
  // trajet, calculé par la même API.
  const seconds = samples.map((_, i) => {
    const raw = durationRow[i];
    if (raw === null || raw === undefined) return null;
    const meters = distanceRow[i];
    if (typeof meters !== 'number') return raw;
    return meters === 0 ? 0 : correctedSeconds(meters, request.mode);
  });

  const contours = minutes.map((m) => buildContour(m, samples, seconds));

  return {
    center: request.center,
    mode: request.mode,
    contours,
    engine,
  };
}
