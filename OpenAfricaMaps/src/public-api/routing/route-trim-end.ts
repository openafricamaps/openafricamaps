import { flatDistanceMeters, projectPointOnSegment } from './route-geometry';

/**
 * À l'arrivée : supprime les dépassements (ex : OSRM qui continue après le
 * lieu et tourne dans un autre carrefour).
 */
export function trimRouteEnd(
  result: [number, number][],
  to?: { latitude: number; longitude: number },
): [number, number][] {
  if (!(
    to &&
    Number.isFinite(to.latitude) &&
    Number.isFinite(to.longitude) &&
    result.length >= 2
  )) {
    return result;
  }

  const minSearch = Math.max(0, result.length - 16);
  let bestIdx = -1;
  let bestDist = Infinity;
  let bestProj: [number, number] | null = null;

  for (let i = result.length - 2; i >= minSearch; i--) {
    const p1 = result[i];
    const p2 = result[i + 1];
    const proj = projectPointOnSegment(to.longitude, to.latitude, p1, p2);

    if (proj.distanceMeters < bestDist) {
      bestDist = proj.distanceMeters;
      bestIdx = i;
      bestProj = proj.point;
    }

    if (bestDist < 15 && result.length - 2 - i > 5) break;
  }

  if (bestIdx >= 0 && bestDist <= 75 && bestProj) {
    const dToP2 = flatDistanceMeters(
      bestProj[1],
      bestProj[0],
      result[bestIdx + 1][1],
      result[bestIdx + 1][0],
    );
    if (bestIdx < result.length - 2 || dToP2 >= 8) {
      const preceding = result.slice(0, bestIdx + 1);
      if (
        preceding.length > 0 &&
        flatDistanceMeters(
          preceding[preceding.length - 1][1],
          preceding[preceding.length - 1][0],
          bestProj[1],
          bestProj[0],
        ) < 2
      ) {
        result = preceding;
      } else {
        result = [...preceding, bestProj];
      }
    }
  }

  return result;
}
