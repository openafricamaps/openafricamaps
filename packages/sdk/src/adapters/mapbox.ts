import type { OamClient } from '../client';
import type { TransportMode } from '../types';

type MapboxLngLat = readonly [number, number];

/**
 * Drop-in adapter mimicking Mapbox Search / Directions / Isochrone / Optimization shapes.
 */
export class MapboxAdapter {
  constructor(private readonly client: OamClient) {}

  async forwardGeocode(params: {
    query: string;
    country?: string;
    proximity?: MapboxLngLat;
    language?: string;
    limit?: number;
  }) {
    const res = await this.client.geocode({
      q: params.query,
      country: params.country,
      at: params.proximity
        ? { latitude: params.proximity[1], longitude: params.proximity[0] }
        : undefined,
      lang: params.language,
      limit: params.limit,
    });
    return {
      type: 'FeatureCollection' as const,
      features: res.data.map((item) => ({
        type: 'Feature' as const,
        place_name: item.name,
        text: item.name,
        center: [item.location.longitude, item.location.latitude] as [
          number,
          number,
        ],
        geometry: {
          type: 'Point' as const,
          coordinates: [item.location.longitude, item.location.latitude] as [
            number,
            number,
          ],
        },
        properties: {
          source: item.source,
          ...(item.plusCode ? { plus_code: item.plusCode.global } : {}),
        },
      })),
    };
  }

  async reverseGeocode(lngLat: MapboxLngLat, opts?: { language?: string }) {
    const res = await this.client.reverse(
      { latitude: lngLat[1], longitude: lngLat[0] },
      { lang: opts?.language },
    );
    const label = [
      res.data.landmark?.name,
      res.data.locality?.name,
      res.data.country?.name,
    ]
      .filter((s): s is string => Boolean(s))
      .join(', ');
    return {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          place_name: label,
          center: [res.data.location.longitude, res.data.location.latitude] as [
            number,
            number,
          ],
          geometry: {
            type: 'Point' as const,
            coordinates: [
              res.data.location.longitude,
              res.data.location.latitude,
            ] as [number, number],
          },
          properties: {
            resolution: res.data.resolution,
          },
        },
      ],
    };
  }

  async getDirections(params: {
    waypoints: MapboxLngLat[];
    profile?: 'driving' | 'driving-traffic' | 'walking' | 'cycling';
    alternatives?: boolean;
    language?: string;
  }) {
    const profileMap: Record<string, TransportMode> = {
      driving: 'driving',
      'driving-traffic': 'driving',
      walking: 'walking',
      cycling: 'cycling',
    };
    const [from, ...rest] = params.waypoints;
    const to = rest.pop() ?? from;
    const res = await this.client.directions({
      from: { latitude: from[1], longitude: from[0] },
      to: { latitude: to[1], longitude: to[0] },
      via: rest.map((p) => ({ latitude: p[1], longitude: p[0] })),
      mode: profileMap[params.profile ?? 'driving'] ?? 'driving',
      alternatives: params.alternatives,
    });
    return {
      code: 'Ok',
      routes: res.data.routes.map((r) => ({
        distance: r.distanceMeters,
        duration: r.durationSeconds,
        geometry: r.geometry,
        legs: r.legs.map((l) => ({
          distance: l.distanceMeters,
          duration: l.durationSeconds,
          steps: l.maneuvers,
        })),
      })),
    };
  }

  async getIsochrone(params: {
    coordinates: MapboxLngLat;
    contoursMinutes: number[];
    profile?: 'driving' | 'walking' | 'cycling';
  }) {
    const res = await this.client.isochrone({
      center: { latitude: params.coordinates[1], longitude: params.coordinates[0] },
      contours: params.contoursMinutes,
      mode: params.profile ?? 'driving',
    });
    return {
      type: 'FeatureCollection' as const,
      features: res.data.contours
        .filter((c) => c.polygon !== null)
        .map((c) => ({
          type: 'Feature' as const,
          properties: { contour: c.minutes },
          geometry: c.polygon!,
        })),
    };
  }
}
