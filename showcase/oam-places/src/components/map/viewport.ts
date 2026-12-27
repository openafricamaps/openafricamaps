import type { Bounds, Position } from '@/domain/place';

const TILE = 512;

/**
 * Zone visible pour un centre, un zoom et une taille en pixels (Web Mercator).
 * La liste n'attend ainsi pas que la carte soit dessinée.
 */
export function boundsOf(center: Position, zoom: number, width: number, height: number): Bounds {
  const world = TILE * 2 ** zoom;
  const x = ((center.longitude + 180) / 360) * world;
  const sin = Math.sin((center.latitude * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * world;
  const longitude = (px: number) => (px / world) * 360 - 180;
  const latitude = (py: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / world))) * 180) / Math.PI;
  return [
    longitude(x - width / 2),
    latitude(y + height / 2),
    longitude(x + width / 2),
    latitude(y - height / 2),
  ];
}
