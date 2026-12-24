import type { OamClient } from '../client';
import type { CoordinateInput, TransportMode } from '../types';
import { baseLanguage, locatedMatches } from './geocode-match';

/**
 * Drop-in adapter mimicking Google Maps Platform REST/SDK shapes over OpenAfricaMaps.
 */
export class GoogleMapsAdapter {
  constructor(private readonly client: OamClient) {}

  async geocode(params: {
    address: string;
    region?: string;
    language?: string;
  }) {
    const res = await this.client.geocode({
      q: params.address,
      country: params.region,
      lang: baseLanguage(params.language),
    });
    const matches = locatedMatches(res.data);
    return {
      status: matches.length > 0 ? 'OK' : 'ZERO_RESULTS',
      results: matches.map((item) => ({
        formatted_address: item.displayName ?? item.name,
        geometry: {
          location: {
            lat: item.location.latitude,
            lng: item.location.longitude,
          },
        },
        plus_code:
          item.type === 'plus_code' ? { global_code: item.name } : undefined,
      })),
    };
  }

  async reverseGeocode(params: {
    latlng: { lat: number; lng: number };
    language?: string;
  }) {
    const res = await this.client.reverse(
      { latitude: params.latlng.lat, longitude: params.latlng.lng },
      { lang: baseLanguage(params.language) },
    );
    const { humanAddress, plusCode } = res.data;
    return {
      status: 'OK',
      results: [
        {
          formatted_address: humanAddress,
          geometry: {
            location: { lat: params.latlng.lat, lng: params.latlng.lng },
          },
          plus_code: {
            global_code: plusCode.global,
          },
        },
      ],
    };
  }

  async directions(params: {
    origin: { lat: number; lng: number } | CoordinateInput;
    destination: { lat: number; lng: number } | CoordinateInput;
    mode?: 'driving' | 'walking' | 'bicycling' | 'motorcycle';
    language?: string;
  }) {
    const modeMap: Record<string, TransportMode> = {
      driving: 'driving',
      walking: 'walking',
      bicycling: 'cycling',
      motorcycle: 'motorcycle',
    };
    const res = await this.client.navigation({
      from: toCoord(params.origin),
      to: toCoord(params.destination),
      mode: modeMap[params.mode ?? 'driving'] ?? 'driving',
      lang: baseLanguage(params.language),
    });
    const fallback = res.meta.modeFallback;
    return {
      status: res.data.routes.length > 0 ? 'OK' : 'ZERO_RESULTS',
      routes: res.data.routes.map((route) => ({
        // Says when a motorcycle route was computed for a car.
        warnings: fallback ? [fallback.message] : [],
        legs: route.legs.map((leg) => ({
          distance: {
            value: leg.distanceMeters,
            text: `${(leg.distanceMeters / 1000).toFixed(1)} km`,
          },
          duration: {
            value: Math.round(leg.durationSeconds),
            text: `${Math.round(leg.durationSeconds / 60)} mins`,
          },
          steps: leg.maneuvers.map((m) => ({
            html_instructions: m.instruction ?? m.type,
            distance: { value: m.distanceMeters },
            duration: { value: Math.round(m.durationSeconds) },
            start_location: {
              lat: m.location.latitude,
              lng: m.location.longitude,
            },
          })),
        })),
        overview_polyline: {
          geojson: route.geometry,
        },
      })),
    };
  }

  async distanceMatrix(params: {
    origins: Array<{ lat: number; lng: number } | CoordinateInput>;
    destinations: Array<{ lat: number; lng: number } | CoordinateInput>;
    mode?: 'driving' | 'walking' | 'bicycling' | 'motorcycle';
  }) {
    const modeMap: Record<string, TransportMode> = {
      driving: 'driving',
      walking: 'walking',
      bicycling: 'cycling',
      motorcycle: 'motorcycle',
    };
    const res = await this.client.matrix({
      origins: params.origins.map(toCoord),
      destinations: params.destinations.map(toCoord),
      mode: modeMap[params.mode ?? 'driving'] ?? 'driving',
    });
    return {
      status: 'OK',
      rows: res.data.durations.map((row, i) => ({
        elements: row.map((dur, j) => ({
          status: dur === null ? 'ZERO_RESULTS' : 'OK',
          duration:
            dur === null
              ? undefined
              : {
                  value: Math.round(dur),
                  text: `${Math.round(dur / 60)} mins`,
                },
          distance:
            res.data.distances[i]?.[j] == null
              ? undefined
              : {
                  value: res.data.distances[i][j]!,
                  text: `${(res.data.distances[i][j]! / 1000).toFixed(1)} km`,
                },
        })),
      })),
    };
  }

  staticMapUrl(params: {
    center: { lat: number; lng: number };
    zoom?: number;
    size?: string;
    markers?: string[];
  }): string {
    return this.client.staticMapUrl({
      center: `${params.center.lat},${params.center.lng}`,
      zoom: params.zoom,
      size: params.size,
      markers: params.markers,
    });
  }
}

function toCoord(
  input: { lat: number; lng: number } | CoordinateInput,
): CoordinateInput {
  if (typeof input === 'string') return input;
  if (Array.isArray(input)) return input as readonly [number, number];
  if ('lat' in input && 'lng' in input) {
    return { latitude: input.lat, longitude: input.lng };
  }
  return input as CoordinateInput;
}
