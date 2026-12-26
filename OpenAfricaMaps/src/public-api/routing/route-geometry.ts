/** Géométrie plane locale, suffisante à l'échelle d'une rue. */

/** Distance plane approchée entre deux points proches, en mètres. */
export function flatDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const midLatRad = ((lat1 + lat2) / 2) * (Math.PI / 180);
  const dy = (lat2 - lat1) * 111320;
  const dx = (lng2 - lng1) * 111320 * Math.cos(midLatRad);
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Projette un point [lng, lat] sur un segment [p1, p2].
 */
export function projectPointOnSegment(
  lng: number,
  lat: number,
  p1: [number, number],
  p2: [number, number],
): { point: [number, number]; distanceMeters: number; t: number } {
  const midLatRad = ((p1[1] + p2[1]) / 2) * (Math.PI / 180);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos(midLatRad);

  const px = (lng - p1[0]) * metersPerDegLng;
  const py = (lat - p1[1]) * metersPerDegLat;
  const dx = (p2[0] - p1[0]) * metersPerDegLng;
  const dy = (p2[1] - p1[1]) * metersPerDegLat;

  const segLenSq = dx * dx + dy * dy;
  const t =
    segLenSq > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / segLenSq)) : 0;

  const projLng = p1[0] + t * (p2[0] - p1[0]);
  const projLat = p1[1] + t * (p2[1] - p1[1]);

  const ddx = px - t * dx;
  const ddy = py - t * dy;
  const dist = Math.sqrt(ddx * ddx + ddy * ddy);

  return { point: [projLng, projLat], distanceMeters: dist, t };
}
