import type { RouteManeuver } from '../route-maneuver.types';
import type {
  Route,
  RouteLeg,
  RouteRequest,
  RouteResult,
} from '../routing.types';
import { congestionMultiplier } from '../traffic-profile';
import { decodeValhallaPolyline } from './valhalla-polyline';
import {
  postValhalla,
  valhallaCostingForMode,
  valhallaCostingOptions,
} from './valhalla.config';

export interface ValhallaManeuver {
  type: number;
  length: number; // kilometers
  time: number; // seconds
  begin_shape_index: number;
  street_names?: string[];
  roundabout_exit_count?: number;
}

export interface ValhallaLeg {
  summary: { length: number; time: number };
  shape: string;
  maneuvers?: ValhallaManeuver[];
}

export interface ValhallaTrip {
  legs: ValhallaLeg[];
  summary: { length: number; time: number };
}

export interface ValhallaRouteResponse {
  trip: ValhallaTrip;
  alternates?: Array<{ trip: ValhallaTrip }>;
}

const MANEUVER_MAP: Record<
  number,
  { type: RouteManeuver['type']; modifier?: RouteManeuver['modifier'] }
> = {
  1: { type: 'depart' },
  2: { type: 'depart', modifier: 'right' },
  3: { type: 'depart', modifier: 'left' },
  4: { type: 'arrive' },
  5: { type: 'arrive', modifier: 'right' },
  6: { type: 'arrive', modifier: 'left' },
  7: { type: 'continue', modifier: 'straight' },
  8: { type: 'continue', modifier: 'straight' },
  9: { type: 'turn', modifier: 'slight right' },
  10: { type: 'turn', modifier: 'right' },
  11: { type: 'turn', modifier: 'sharp right' },
  12: { type: 'turn', modifier: 'uturn' },
  13: { type: 'turn', modifier: 'uturn' },
  14: { type: 'turn', modifier: 'sharp left' },
  15: { type: 'turn', modifier: 'left' },
  16: { type: 'turn', modifier: 'slight left' },
  18: { type: 'ramp', modifier: 'right' },
  19: { type: 'ramp', modifier: 'left' },
  20: { type: 'ramp', modifier: 'right' },
  21: { type: 'ramp', modifier: 'left' },
  23: { type: 'fork', modifier: 'straight' },
  24: { type: 'merge', modifier: 'straight' },
  25: { type: 'merge', modifier: 'straight' },
  26: { type: 'roundabout' },
  27: { type: 'roundabout' },
  28: { type: 'fork', modifier: 'right' },
  29: { type: 'fork', modifier: 'left' },
};

export function mapValhallaTripToRoute(
  trip: ValhallaTrip,
  congestion: number,
): Route {
  const coordinates: [number, number][] = [];
  const legs: RouteLeg[] = [];

  for (const leg of trip.legs) {
    const legCoords = decodeValhallaPolyline(leg.shape);
    for (let i = 0; i < legCoords.length; i++) {
      // Avoid duplicating seam vertices between legs
      if (i === 0 && coordinates.length > 0) continue;
      coordinates.push(legCoords[i]);
    }

    const maneuvers: RouteManeuver[] = (leg.maneuvers ?? []).map((m) => {
      const mapped = MANEUVER_MAP[m.type] ?? { type: 'continue' };
      const pt = legCoords[m.begin_shape_index] ?? legCoords[0] ?? [0, 0];
      const importance: RouteManeuver['importance'] =
        mapped.type === 'depart' ||
        mapped.type === 'arrive' ||
        mapped.type === 'roundabout' ||
        mapped.modifier === 'uturn'
          ? 'critical'
          : mapped.type === 'turn' || mapped.type === 'fork'
            ? 'important'
            : 'low';
      return {
        type: mapped.type,
        ...(mapped.modifier ? { modifier: mapped.modifier } : {}),
        ...(m.roundabout_exit_count !== undefined
          ? { exit: m.roundabout_exit_count }
          : {}),
        streetName: m.street_names?.[0] ?? null,
        distanceMeters: Math.round(m.length * 1000),
        durationSeconds: Math.round(m.time * congestion * 10) / 10,
        location: { latitude: pt[1], longitude: pt[0] },
        importance,
      };
    });

    legs.push({
      distanceMeters: Math.round(leg.summary.length * 1000),
      durationSeconds: Math.round(leg.summary.time * congestion * 10) / 10,
      maneuvers,
    });
  }

  return {
    distanceMeters: Math.round(trip.summary.length * 1000),
    durationSeconds: Math.round(trip.summary.time * congestion * 10) / 10,
    geometry: { type: 'LineString', coordinates },
    legs,
  };
}

export async function valhallaRoute(
  request: RouteRequest,
): Promise<RouteResult> {
  const costing = valhallaCostingForMode(request.mode);
  const costingOptions = valhallaCostingOptions(request.mode, request.avoid);
  const payload = {
    locations: request.waypoints.map((w) => ({
      lat: w.latitude,
      lon: w.longitude,
    })),
    costing,
    ...(costingOptions ? { costing_options: costingOptions } : {}),
    ...(request.alternatives ? { alternates: 2 } : {}),
    directions_options: {
      units: 'kilometers',
      ...(request.language ? { language: request.language } : {}),
    },
  };

  const data = await postValhalla<ValhallaRouteResponse>('/route', payload);
  const congestion = congestionMultiplier(request.departureTime, request.mode);
  const routes: Route[] = [mapValhallaTripToRoute(data.trip, congestion)];
  for (const alt of data.alternates ?? []) {
    if (alt?.trip) routes.push(mapValhallaTripToRoute(alt.trip, congestion));
  }
  return { routes, engine: 'valhalla' };
}
