import type { OamClient } from '../client';
import type { CoordinateInput, PlaceItem, TransportMode } from '../types';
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

  /** Suggestions while typing, as Places Autocomplete returns them. */
  async placeAutocomplete(params: {
    input: string;
    location?: { lat: number; lng: number };
    region?: string;
    language?: string;
  }) {
    const res = await this.client.autocomplete({
      q: params.input,
      country: params.region,
      at: params.location && toCoord(params.location),
      lang: baseLanguage(params.language),
    });
    return {
      status: res.data.length > 0 ? 'OK' : 'ZERO_RESULTS',
      predictions: res.data.map((item) => {
        const description = item.displayName ?? item.name;
        return {
          description,
          place_id: item.id,
          matched_substrings: item.matchedSubstrings ?? [],
          structured_formatting: {
            main_text: item.name,
            secondary_text: description
              .slice(description.startsWith(item.name) ? item.name.length : 0)
              .replace(/^[,\s]+/, ''),
          },
        };
      }),
    };
  }

  /** `type` is a category of `client.categories()`, e.g. "pharmacie". */
  async nearbySearch(params: {
    location: { lat: number; lng: number };
    radius?: number;
    type?: string;
    keyword?: string;
    opennow?: boolean;
  }) {
    const res = await this.client.places({
      near: toCoord(params.location),
      radiusMeters: params.radius,
      category: params.type,
      q: params.keyword,
      openNow: params.opennow,
    });
    return {
      status: res.data.length > 0 ? 'OK' : 'ZERO_RESULTS',
      results: res.data.map(toGooglePlace),
    };
  }

  async placeDetails(params: { place_id: string }) {
    const { data } = await this.client.place(params.place_id);
    return {
      status: 'OK',
      result: {
        ...toGooglePlace(data),
        formatted_phone_number: data.contact.phone ?? undefined,
        website: data.contact.website ?? undefined,
      },
    };
  }

  /** Shape of the Google Address Validation API, reduced to what is known. */
  async validateAddress(params: {
    address: { addressLines: string[]; regionCode?: string };
  }) {
    const { data } = await this.client.validateAddress({
      address: params.address.addressLines.join(', '),
      country: params.address.regionCode,
    });
    const is = (status: string) =>
      data.parts.some((part) => part.status === status);
    return {
      result: {
        verdict: {
          addressComplete: data.verdict === 'CONFIRMED',
          hasUnconfirmedComponents: is('NOT_FOUND') || is('AMBIGUOUS'),
          hasReplacedComponents: is('CORRECTED'),
        },
        address: { formattedAddress: data.suggestedAddress },
        geocode: data.location && {
          location: data.location,
          plusCode: { globalCode: data.place?.plusCode.global },
        },
      },
    };
  }

  /** `timestamp` in seconds, as Google takes it. */
  async timezone(params: {
    location: { lat: number; lng: number };
    timestamp?: number;
    language?: string;
  }) {
    const { data } = await this.client.timeZone(toCoord(params.location), {
      time:
        params.timestamp === undefined
          ? undefined
          : new Date(params.timestamp * 1000),
      lang: baseLanguage(params.language),
    });
    return {
      status: 'OK',
      timeZoneId: data.timeZone,
      timeZoneName: data.name,
      /** Summer time included: it is not told apart. */
      rawOffset: data.utcOffsetMinutes * 60,
      dstOffset: 0,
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

function toGooglePlace(place: PlaceItem) {
  return {
    place_id: place.id,
    name: place.name,
    vicinity: place.address ?? place.geo.locality?.name,
    types: place.category ? [place.category.slug] : [],
    geometry: {
      location: {
        lat: place.location.latitude,
        lng: place.location.longitude,
      },
    },
    opening_hours:
      place.isOpenNow === null ? undefined : { open_now: place.isOpenNow },
  };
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
