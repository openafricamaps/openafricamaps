import type { MapView } from './types';

/** Change quand le cadre voulu change, et seulement alors. */
export function viewKey(view: MapView | null | undefined): string {
  if (!view) return '';
  if ('fit' in view) {
    const points =
      'coordinates' in view.fit
        ? view.fit.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }))
        : view.fit;
    const ends = [points[0], points[points.length >> 1], points.at(-1)];
    return `fit:${points.length}:${ends.map((p) => (p ? `${p.latitude},${p.longitude}` : '')).join(';')}`;
  }
  const { follow, heading, zoom } = view;
  return `follow:${follow.latitude},${follow.longitude}:${heading ?? ''}:${zoom ?? ''}`;
}
