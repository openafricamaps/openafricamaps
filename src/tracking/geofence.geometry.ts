import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { PublicApiError, PublicErrorCode } from '../public-api/public-api.errors';

export type Position2D = [number, number];

export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: Position2D[][];
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: Position2D[][][];
}

export type GeofenceGeoJson = GeoJsonPolygon | GeoJsonMultiPolygon;

export function normalizeGeofenceGeometry(input: unknown): GeoJsonMultiPolygon {
  if (!input || typeof input !== 'object') {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Geofence "geometry" must be a valid GeoJSON Polygon or MultiPolygon.',
      'geometry',
    );
  }
  const obj = input as { type?: unknown; coordinates?: unknown };
  if (obj.type === 'Polygon') {
    const rings = validatePolygonCoordinates(obj.coordinates, 'geometry.coordinates');
    return { type: 'MultiPolygon', coordinates: [rings] };
  }
  if (obj.type === 'MultiPolygon') {
    if (!Array.isArray(obj.coordinates) || obj.coordinates.length === 0) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        'GeoJSON MultiPolygon "coordinates" must be a non-empty array of polygons.',
        'geometry',
      );
    }
    const polys = obj.coordinates.map((poly, idx) =>
      validatePolygonCoordinates(poly, `geometry.coordinates[${idx}]`),
    );
    return { type: 'MultiPolygon', coordinates: polys };
  }
  throw PublicApiError.badRequest(
    PublicErrorCode.INVALID_PARAMETER,
    'Geofence "geometry.type" must be "Polygon" or "MultiPolygon".',
    'geometry',
  );
}

function validatePolygonCoordinates(coords: unknown, field: string): Position2D[][] {
  if (!Array.isArray(coords) || coords.length === 0) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `${field} must contain at least an outer linear ring.`,
      'geometry',
    );
  }
  return coords.map((ring, rIdx) => {
    if (!Array.isArray(ring) || ring.length < 4) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `${field}[${rIdx}] must be a closed ring of at least 4 [lng, lat] vertices.`,
        'geometry',
      );
    }
    const normalized: Position2D[] = ring.map((pt, pIdx) => {
      if (!Array.isArray(pt) || pt.length < 2) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_COORDINATES,
          `Invalid vertex at ${field}[${rIdx}][${pIdx}].`,
          'geometry',
        );
      }
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (
        !Number.isFinite(lng) ||
        !Number.isFinite(lat) ||
        lng < -180 ||
        lng > 180 ||
        lat < -90 ||
        lat > 90
      ) {
        throw PublicApiError.badRequest(
          PublicErrorCode.INVALID_COORDINATES,
          `Out-of-range vertex [${lng}, ${lat}] in geofence geometry.`,
          'geometry',
        );
      }
      return [lng, lat];
    });
    const first = normalized[0];
    const last = normalized[normalized.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      normalized.push([first[0], first[1]]);
    }
    return normalized;
  });
}

export function validateWebhookUrl(
  rawUrl: string,
  allowLocal = process.env.OAM_ALLOW_LOCAL_WEBHOOKS === 'true',
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'Invalid webhookUrl format.',
      'webhookUrl',
    );
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'webhookUrl must use http:// or https://.',
      'webhookUrl',
    );
  }
  if (!allowLocal && isPrivateOrLocalHost(parsed.hostname)) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      'webhookUrl cannot target localhost or private network addresses.',
      'webhookUrl',
    );
  }
  return parsed;
}

export function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const ipVer = isIP(host);
  if (ipVer === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVer === 6) {
    if (
      host === '::1' ||
      host === '::' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd')
    ) {
      return true;
    }
  }
  return false;
}

export function signWebhookPayload(secret: string, rawBody: string): string {
  const mac = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return `sha256=${mac}`;
}
