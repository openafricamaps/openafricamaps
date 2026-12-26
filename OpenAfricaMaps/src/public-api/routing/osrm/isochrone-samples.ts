import type { RoutePoint, TransportMode } from '../routing.types';
import { type IsochroneSample, offset } from './isochrone-geometry';
import { SPEED_KMH } from './osrm.config';

/**
 * Résolution de la grille d'échantillonnage d'une isochrone.
 *
 * 16 rayons × 6 anneaux = 96 points, plus le centre : 97 coordonnées, sous le
 * plafond de 100 que les serveurs OSRM imposent au service `/table`. Monter la
 * résolution obligerait à découper en plusieurs appels — donc à multiplier le
 * coût pour un contour à peine plus lisse.
 */
const ISOCHRONE_BEARINGS = 16;
const ISOCHRONE_RINGS = 6;

/**
 * Marge sur la portée maximale échantillonnée.
 *
 * La vitesse de référence est une MOYENNE : sur un axe rapide, le budget de
 * temps porte plus loin. Sans marge, le contour serait tronqué net au bord de
 * la grille — un artefact que l'utilisateur lirait comme une limite réelle.
 * À 1,35, des rayons butaient sur ce bord à Bamako (30 min en voiture).
 */
const ISOCHRONE_REACH_MARGIN = 1.8;

/** Grille radiale autour du centre, dimensionnée pour le plus grand budget. */
export function isochroneSamples(
  center: RoutePoint,
  mode: TransportMode,
  maxMinutes: number,
): IsochroneSample[] {
  // Portée maximale plausible, avec une marge : la vitesse corrigée est une
  // moyenne, et des axes rapides portent plus loin. Sans marge, le contour
  // serait systématiquement tronqué au bord de la grille.
  const maxRadiusMeters =
    SPEED_KMH[mode] * 1000 * (maxMinutes / 60) * ISOCHRONE_REACH_MARGIN;

  const samples: IsochroneSample[] = [];
  for (let b = 0; b < ISOCHRONE_BEARINGS; b += 1) {
    const bearing = (360 / ISOCHRONE_BEARINGS) * b;
    for (let r = 1; r <= ISOCHRONE_RINGS; r += 1) {
      samples.push({
        bearing: b,
        ring: r,
        point: offset(center, bearing, (maxRadiusMeters * r) / ISOCHRONE_RINGS),
      });
    }
  }

  return samples;
}
