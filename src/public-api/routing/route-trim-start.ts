import { flatDistanceMeters, projectPointOnSegment } from './route-geometry';

/**
 * Au départ : supprime les amorces parasites (ex : OSRM qui démarre sur une
 * rue transversale derrière le véhicule avant de tourner).
 */
export function trimRouteStart(
  result: [number, number][],
  from?: { latitude: number; longitude: number },
): [number, number][] {
  if (!(
    from &&
    Number.isFinite(from.latitude) &&
    Number.isFinite(from.longitude)
  )) {
    return result;
  }

  const maxSearch = Math.min(result.length - 1, 15);
  let bestIdx = -1;
  let bestDist = Infinity;
  let bestProj: [number, number] | null = null;
  let cumDist = 0;

  for (let i = 0; i < maxSearch; i++) {
    const p1 = result[i];
    const p2 = result[i + 1];
    const segDist = flatDistanceMeters(p1[1], p1[0], p2[1], p2[0]);
    const proj = projectPointOnSegment(from.longitude, from.latitude, p1, p2);

    if (proj.distanceMeters < bestDist) {
      bestDist = proj.distanceMeters;
      bestIdx = i;
      bestProj = proj.point;
    }

    cumDist += segDist;
    if (cumDist > 600 && bestDist < 30) break;
  }

  if (bestIdx >= 0 && bestDist <= 75 && bestProj) {
    const dFromP1 = flatDistanceMeters(
      result[bestIdx][1],
      result[bestIdx][0],
      bestProj[1],
      bestProj[0],
    );
    if (bestIdx > 0 || dFromP1 >= 8) {
      const remaining = result.slice(bestIdx + 1);
      if (
        remaining.length > 0 &&
        flatDistanceMeters(
          bestProj[1],
          bestProj[0],
          remaining[0][1],
          remaining[0][0],
        ) < 2
      ) {
        result = remaining;
      } else {
        result = [bestProj, ...remaining];
      }
    }
  }

  return result;
}
