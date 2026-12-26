import type { OamClient } from '../client';
import type { TransportMode } from '../types';
import { baseLanguage, locatedMatches } from './geocode-match';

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
      lang: baseLanguage(params.language),
      limit: params.limit,
    });
    return {
      type: 'FeatureCollection' as const,
      features: locatedMatches(res.data).map((item) => ({
        type: 'Feature' as const,
        place_name: item.displayName ?? item.name,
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
          ...(item.type === 'plus_code' ? { plus_code: item.name } : {}),
        },
      })),
    };
  }

  async reverseGeocode(lngLat: MapboxLngLat, opts?: { language?: string }) {
    const res = await this.client.reverse(
      { latitude: lngLat[1], longitude: lngLat[0] },
      { lang: baseLanguage(opts?.language) },
    );
    const [lon, lat] = lngLat;
    return {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          place_name: res.data.humanAddress,
          center: [lon, lat] as [number, number],
          geometry: {
            type: 'Point' as const,
            coordinates: [lon, lat] as [number, number],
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
    /**
     * Adds `instruction` and `voiceInstruction` to the steps. Only between two
     * points and without `alternatives`: the API writes no text otherwise.
     */
    language?: string;
  }) {
    const [from, ...rest] = params.waypoints;
    const to = rest.pop() ?? from;
    const trip = {
      from: { latitude: from[1], longitude: from[0] },
      to: { latitude: to[1], longitude: to[0] },
      mode: toMode(params.profile),
    };
    const lang = baseLanguage(params.language);
    const res =
      lang && rest.length === 0 && !params.alternatives
        ? await this.client.navigation({ ...trip, lang })
        : await this.client.directions({
            ...trip,
            via: rest.map((p) => ({ latitude: p[1], longitude: p[0] })),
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
      center: {
        latitude: params.coordinates[1],
        longitude: params.coordinates[0],
      },
      contours: params.contoursMinutes,
      mode: params.profile ?? 'driving',
    });
    return {
      type: 'FeatureCollection' as const,
      features: res.data.features
        .filter((f) => f.geometry !== null)
        .map((f) => ({
          type: 'Feature' as const,
          properties: { contour: f.properties.minutes },
          geometry: f.geometry!,
        })),
    };
  }

  /** Seconds and metres between every pair, as the Matrix API returns them. */
  async getMatrix(params: {
    coordinates: MapboxLngLat[];
    sources?: number[];
    destinations?: number[];
    profile?: 'driving' | 'driving-traffic' | 'walking' | 'cycling';
  }) {
    const pick = (indexes?: number[]) =>
      (indexes?.map((i) => params.coordinates[i]) ?? params.coordinates).map(
        ([longitude, latitude]) => ({ latitude, longitude }),
      );
    const { data } = await this.client.matrix({
      origins: pick(params.sources),
      destinations: pick(params.destinations),
      mode: toMode(params.profile),
    });
    return {
      code: 'Ok',
      durations: data.durations,
      distances: data.distances,
    };
  }

  /** Best order of the stops, back to the first one. */
  async getOptimization(params: {
    waypoints: MapboxLngLat[];
    profile?: 'driving' | 'driving-traffic' | 'walking' | 'cycling';
    roundtrip?: boolean;
  }) {
    const { data } = await this.client.optimize({
      waypoints: params.waypoints.map(([longitude, latitude]) => ({
        latitude,
        longitude,
      })),
      mode: toMode(params.profile),
      roundtrip: params.roundtrip,
    });
    return {
      code: 'Ok',
      waypoints: data.waypoints.map((stop) => ({
        waypoint_index: stop.tripIndex,
        name: stop.name ?? '',
        location: [stop.location.longitude, stop.location.latitude] as [
          number,
          number,
        ],
      })),
      trips: [
        {
          distance: data.route.distanceMeters,
          duration: data.route.durationSeconds,
          geometry: data.route.geometry,
        },
      ],
    };
  }
}

function toMode(profile = 'driving'): TransportMode {
  return profile === 'driving-traffic' ? 'driving' : (profile as TransportMode);
}
