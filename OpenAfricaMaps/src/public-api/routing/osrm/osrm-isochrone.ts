import type {
  IsochroneRequest,
  IsochroneResult,
} from '../routing-operations.types';
import { buildContour } from './isochrone-geometry';
import { isochroneSamples } from './isochrone-samples';
import type { OsrmServiceCall } from './osrm-client';
import { resolveDurationSeconds } from './duration';
import { ENGINE, roadRadiuses } from './osrm.config';

/**
 * Zone atteignable en un temps donné — dérivée du service `/table`.
 *
 * OSRM NE SAIT PAS CALCULER UNE ISOCHRONE. Valhalla, si. Plutôt que
 * d'attendre un changement de moteur, on la dérive par ÉCHANTILLONNAGE
 * RADIAL : on tire `BEARINGS` rayons depuis le centre, on pose `RINGS` points
 * sur chacun, et un seul appel `/table` (une source, tous les points en
 * destination) donne la durée réelle par la route jusqu'à chacun. Pour chaque
 * contour, on interpole sur chaque rayon jusqu'où porte le budget, et ces
 * points forment le polygone.
 *
 * CE QUE CELA VAUT, ET CE QUE CELA NE VAUT PAS
 * Le résultat est une APPROXIMATION : sa finesse est celle de la grille, et
 * il ne creuse pas les enclaves (un lac, une zone sans route à l'intérieur du
 * contour reste dans le polygone). C'est suffisant pour une zone de
 * livraison, un rayon d'intervention ou un filtre de recherche — les usages
 * réels de l'endpoint. Ce ne l'est pas pour un calcul réglementaire.
 *
 * BUDGET DE COORDONNÉES — les serveurs OSRM plafonnent `/table` à 100
 * coordonnées. 16 × 6 = 96 échantillons plus la source tiennent dessous ;
 * augmenter la grille exigerait plusieurs appels, donc un coût multiplié.
 */
export async function osrmIsochrone(
  request: IsochroneRequest,
  callOsrm: OsrmServiceCall,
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
    // The samples may fall at sea or in the desert: only the centre must have a road.
    radiuses: [roadRadiuses(1), ...samples.map(() => 'unlimited')].join(';'),
  });

  const { payload, modeFallback } = await callOsrm<{
    code?: string;
    durations?: Array<Array<number | null>>;
    distances?: Array<Array<number | null>>;
  }>('table', request.mode, coords, query);

  const durationRow = payload.durations?.[0] ?? [];
  const distanceRow = payload.distances?.[0] ?? [];

  // Même durée que les itinéraires et les matrices : celle du profil OSRM, qui
  // distingue une voie rapide d'une piste. Une vitesse moyenne unique donnerait
  // un contour qui contredit l'ETA du même trajet, calculé par la même API.
  const seconds = samples.map((_, i) => {
    const raw = durationRow[i];
    if (raw === null || raw === undefined) return null;
    const meters = distanceRow[i];
    if (typeof meters !== 'number') return raw;
    return resolveDurationSeconds(raw, meters, request.mode, {
      allowZero: true,
      congestion: request.congestion,
    });
  });

  const contours = minutes.map((m) =>
    buildContour(m, request.center, samples, seconds),
  );

  return {
    center: request.center,
    mode: request.mode,
    contours,
    engine: ENGINE,
    modeFallback,
  };
}
