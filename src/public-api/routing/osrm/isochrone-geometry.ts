import type { IsochroneContour } from '../routing-operations.types';
import type { RoutePoint } from '../routing.types';

/** Un point échantillonné : rayon (indice de cap), anneau, position. */
export interface IsochroneSample {
  bearing: number;
  ring: number;
  point: RoutePoint;
}

/**
 * Un contour : le point le plus lointain encore dans le budget, par rayon.
 *
 * Un rayon sans aucun point atteignable est SAUTÉ et non ramené au centre :
 * l'y ramener creuserait une pointe artificielle vers le centre, qui se lit
 * sur une carte comme une zone non desservie alors qu'elle n'est
 * qu'un artefact d'échantillonnage.
 */
export function buildContour(
  minutes: number,
  samples: IsochroneSample[],
  seconds: Array<number | null>,
): IsochroneContour {
  const budget = minutes * 60;
  const furthestByBearing = new Map<number, RoutePoint>();
  const bestRing = new Map<number, number>();

  samples.forEach((sample, index) => {
    const value = seconds[index];
    if (value === null || value > budget) return;
    if ((bestRing.get(sample.bearing) ?? 0) >= sample.ring) return;
    bestRing.set(sample.bearing, sample.ring);
    furthestByBearing.set(sample.bearing, sample.point);
  });

  // Trois sommets distincts au minimum : en deçà, il n'y a pas de surface, et
  // renvoyer un polygone dégénéré ferait planter les moteurs de rendu.
  const ring = [...furthestByBearing.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, point]) => point);

  if (ring.length < 3) {
    return { minutes, reachable: false, polygon: null };
  }

  const coordinates: [number, number][] = ring.map((p) => [
    Number(p.longitude.toFixed(6)),
    Number(p.latitude.toFixed(6)),
  ]);
  // GeoJSON impose un anneau FERMÉ : premier point répété en dernier.
  coordinates.push(coordinates[0]);

  return {
    minutes,
    reachable: true,
    polygon: { type: 'Polygon', coordinates: [coordinates] },
  };
}

/**
 * Point situé à `distanceMeters` du départ, dans la direction `bearing`.
 *
 * Formule de destination géodésique sur sphère. À l'échelle d'une isochrone
 * urbaine, l'écart avec l'ellipsoïde est très inférieur au pas de la grille :
 * une bibliothèque géodésique complète n'achèterait aucune précision utile.
 */
export function offset(
  origin: RoutePoint,
  bearingDegrees: number,
  distanceMeters: number,
): RoutePoint {
  const R = 6371008.8;
  const angular = distanceMeters / R;
  const bearing = (bearingDegrees * Math.PI) / 180;
  const lat1 = (origin.latitude * Math.PI) / 180;
  const lng1 = (origin.longitude * Math.PI) / 180;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) +
      Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );

  return {
    latitude: (lat2 * 180) / Math.PI,
    longitude: (((lng2 * 180) / Math.PI + 540) % 360) - 180,
  };
}
