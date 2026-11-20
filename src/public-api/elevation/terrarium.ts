import type { LatLng } from '../coordinates.types';

const EARTH_RADIUS_METERS = 6_371_000;
const MAX_MERCATOR_LAT = 85.05112878;

export interface TilePixelCoord {
  readonly z: number;
  readonly x: number;
  readonly y: number;
  readonly px: number;
  readonly py: number;
}

export interface SampledPathPoint extends LatLng {
  readonly distanceMeters: number;
}

export interface ElevationSummary {
  readonly minMeters: number | null;
  readonly maxMeters: number | null;
  readonly ascentMeters: number;
  readonly descentMeters: number;
  readonly totalDistanceMeters: number;
  readonly maxSlopePercent: number | null;
}

/**
 * Decodes a Mapzen / Amazon / AWS Open Data Terrarium RGB pixel into elevation (meters):
 * `(R * 256 + G + B / 256) - 32768`.
 */
export function decodeTerrariumRgb(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Inverse helper (useful in tests & DEM generators). */
export function encodeTerrariumRgb(meters: number): [number, number, number] {
  const shifted = Math.max(0, Math.min(65535.996, meters + 32768));
  const r = Math.floor(shifted / 256);
  const rem = shifted - r * 256;
  const g = Math.floor(rem);
  const b = Math.min(255, Math.round((rem - g) * 256));
  return [r, g, b];
}

export function latLngToTilePixel(
  lat: number,
  lng: number,
  zoom = 12,
  tileSize = 256,
): TilePixelCoord {
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  const n = 2 ** zoom;
  const fx = ((lng + 180) / 360) * n;
  const latRad = (clampedLat * Math.PI) / 180;
  const fy =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

  const x = Math.min(n - 1, Math.max(0, Math.floor(fx)));
  const y = Math.min(n - 1, Math.max(0, Math.floor(fy)));
  const px = Math.max(0, Math.min(tileSize - 1e-6, (fx - x) * tileSize));
  const py = Math.max(0, Math.min(tileSize - 1e-6, (fy - y) * tileSize));
  return { z: zoom, x, y, px, py };
}

export function bilinearSample(
  pixels: Uint8Array | Uint8ClampedArray,
  channels: number,
  size: number,
  px: number,
  py: number,
): number {
  const x0 = Math.max(0, Math.min(size - 1, Math.floor(px)));
  const y0 = Math.max(0, Math.min(size - 1, Math.floor(py)));
  const x1 = Math.min(size - 1, x0 + 1);
  const y1 = Math.min(size - 1, y0 + 1);
  const dx = px - x0;
  const dy = py - y0;

  const readAt = (ix: number, iy: number): number => {
    const offset = (iy * size + ix) * channels;
    return decodeTerrariumRgb(
      pixels[offset],
      pixels[offset + 1],
      pixels[offset + 2],
    );
  };

  const v00 = readAt(x0, y0);
  const v10 = readAt(x1, y0);
  const v01 = readAt(x0, y1);
  const v11 = readAt(x1, y1);

  const top = v00 * (1 - dx) + v10 * dx;
  const bottom = v01 * (1 - dx) + v11 * dx;
  return top * (1 - dy) + bottom * dy;
}

export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Resamples a polyline at regular spacing (bounded by `maxSamples`, defaulting to 250).
 */
export function samplePathPoints(
  path: readonly LatLng[],
  sampleDistanceMeters = 100,
  maxSamples = 250,
): SampledPathPoint[] {
  if (path.length === 0) return [];
  if (path.length === 1) {
    return [{ ...path[0], distanceMeters: 0 }];
  }

  let total = 0;
  const segLengths: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const d = haversineMeters(path[i - 1], path[i]);
    segLengths.push(d);
    total += d;
  }

  if (total === 0) {
    return [{ ...path[0], distanceMeters: 0 }];
  }

  const effectiveStep = Math.max(
    Math.max(5, sampleDistanceMeters),
    total / Math.max(1, maxSamples - 1),
  );
  const samples: SampledPathPoint[] = [
    { latitude: path[0].latitude, longitude: path[0].longitude, distanceMeters: 0 },
  ];

  let nextTarget = effectiveStep;
  let traversed = 0;

  for (let i = 1; i < path.length; i++) {
    const segLen = segLengths[i - 1];
    if (segLen <= 0) continue;
    const start = path[i - 1];
    const end = path[i];
    while (nextTarget < traversed + segLen && samples.length < maxSamples - 1) {
      const t = (nextTarget - traversed) / segLen;
      samples.push({
        latitude: Number((start.latitude + (end.latitude - start.latitude) * t).toFixed(6)),
        longitude: Number((start.longitude + (end.longitude - start.longitude) * t).toFixed(6)),
        distanceMeters: Math.round(nextTarget),
      });
      nextTarget += effectiveStep;
    }
    traversed += segLen;
  }

  const last = path[path.length - 1];
  const prevSample = samples[samples.length - 1];
  if (
    prevSample.latitude !== last.latitude ||
    prevSample.longitude !== last.longitude
  ) {
    samples.push({
      latitude: last.latitude,
      longitude: last.longitude,
      distanceMeters: Math.round(total),
    });
  }
  return samples;
}

export function summarizeElevationProfile(
  points: ReadonlyArray<{ elevationMeters: number | null; distanceMeters: number }>,
): ElevationSummary {
  const valid = points.filter(
    (p): p is { elevationMeters: number; distanceMeters: number } =>
      p.elevationMeters !== null && Number.isFinite(p.elevationMeters),
  );
  const totalDistanceMeters =
    points.length > 0 ? points[points.length - 1].distanceMeters : 0;

  if (valid.length === 0) {
    return {
      minMeters: null,
      maxMeters: null,
      ascentMeters: 0,
      descentMeters: 0,
      totalDistanceMeters,
      maxSlopePercent: null,
    };
  }

  let min = valid[0].elevationMeters;
  let max = valid[0].elevationMeters;
  let ascent = 0;
  let descent = 0;
  let maxSlope: number | null = null;

  for (let i = 0; i < valid.length; i++) {
    const elev = valid[i].elevationMeters;
    if (elev < min) min = elev;
    if (elev > max) max = elev;
    if (i > 0) {
      const deltaElev = elev - valid[i - 1].elevationMeters;
      if (deltaElev > 0) ascent += deltaElev;
      else descent += Math.abs(deltaElev);
      const horiz = valid[i].distanceMeters - valid[i - 1].distanceMeters;
      if (horiz >= 1) {
        const slope = Math.abs((deltaElev / horiz) * 100);
        if (maxSlope === null || slope > maxSlope) maxSlope = slope;
      }
    }
  }

  return {
    minMeters: Number(min.toFixed(1)),
    maxMeters: Number(max.toFixed(1)),
    ascentMeters: Math.round(ascent),
    descentMeters: Math.round(descent),
    totalDistanceMeters,
    maxSlopePercent: maxSlope === null ? null : Number(maxSlope.toFixed(1)),
  };
}
