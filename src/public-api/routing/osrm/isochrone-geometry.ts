import type { IsochroneContour } from '../routing-operations.types';
import type { RoutePoint } from '../routing.types';

/** Un point échantillonné : rayon (indice de cap), anneau, position. */
export interface IsochroneSample {
  bearing: number;
  ring: number;
  point: RoutePoint;
}

/**
 * Un contour : jusqu'où le budget de temps porte, par rayon.
 *
 * La limite est interpolée entre le dernier anneau atteint et le suivant. Sans
 * cela, elle sauterait d'anneau en anneau, et un contour de 5 min demandé avec
 * un de 30 (la grille est à l'échelle du plus grand) serait dit inaccessible
 * alors que seul son premier anneau tombe trop loin.
 *
 * Un rayon sans route atteignable est SAUTÉ et non ramené au centre : l'y
 * ramener creuserait une pointe artificielle, qui se lit sur une carte comme
 * une zone non desservie.
 */
export function buildContour(
  minutes: number,
  center: RoutePoint,
  samples: IsochroneSample[],
  seconds: Array<number | null>,
): IsochroneContour {
  const budget = minutes * 60;
  const ring = [...samplesByBearing(samples, seconds).values()]
    .map((ray) => reachAlong(ray, center, budget))
    .filter((point) => point !== null);

  // Trois sommets distincts au minimum : en deçà, il n'y a pas de surface, et
  // renvoyer un polygone dégénéré ferait planter les moteurs de rendu.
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

interface TimedPoint {
  point: RoutePoint;
  seconds: number | null;
}

/** Rayons triés par cap, chacun du premier au dernier anneau. */
function samplesByBearing(
  samples: IsochroneSample[],
  seconds: Array<number | null>,
): Map<number, TimedPoint[]> {
  const order = samples
    .map((sample, index) => ({ sample, seconds: seconds[index] ?? null }))
    .sort(
      (a, b) =>
        a.sample.bearing - b.sample.bearing || a.sample.ring - b.sample.ring,
    );
  const rays = new Map<number, TimedPoint[]>();
  for (const { sample, seconds: value } of order) {
    const ray = rays.get(sample.bearing) ?? [];
    ray.push({ point: sample.point, seconds: value });
    rays.set(sample.bearing, ray);
  }
  return rays;
}

/** Point le plus lointain dans le budget sur un rayon, `null` si aucun. */
function reachAlong(
  ray: TimedPoint[],
  center: RoutePoint,
  budget: number,
): RoutePoint | null {
  const last = ray.findLastIndex(
    (s) => s.seconds !== null && s.seconds <= budget,
  );
  const from = last === -1 ? { point: center, seconds: 0 } : ray[last];
  const next = ray[last + 1];
  if (!next || next.seconds === null) return last === -1 ? null : from.point;

  const start = from.seconds ?? 0;
  const share = (budget - start) / (next.seconds - start);
  return {
    latitude:
      from.point.latitude + (next.point.latitude - from.point.latitude) * share,
    longitude:
      from.point.longitude +
      (next.point.longitude - from.point.longitude) * share,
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
