import { Injectable } from '@nestjs/common';
import type { OptimizeFleetDto } from '../../dto/optimize-fleet.dto';
import { PublicApiError, PublicErrorCode } from '../../public-api.errors';
import { RoutingService } from '../routing.service';
import type {
  ModeFallback,
  Route,
  RoutePoint,
  TransportMode,
} from '../routing.types';
import {
  solveFleet,
  tourTimes,
  type FleetProblem,
  type FleetStop,
  type TourTimes,
} from './solve-fleet';

/** Limit of the routing engine for one matrix. */
const MAX_DISTINCT_POINTS = 100;

export interface FleetTourStop {
  stop: string;
  arrival: string;
  /** Later than the arrival when the vehicle waits for `notBefore`. */
  serviceStart: string;
  departure: string;
  waitingSeconds: number;
}

export interface FleetTour {
  vehicle: string;
  stops: FleetTourStop[];
  /** Sum of the `demand` carried. */
  load: number;
  departure: string;
  end: string;
  /** From departure to end, waits and time on the spot included. */
  durationSeconds: number;
  travelSeconds: number;
  distanceMeters: number;
  /** GeoJSON, so [longitude, latitude]; null with `geometry: false`. */
  geometry: Route['geometry'] | null;
}

/**
 * `UNREACHABLE`: no road. `CAPACITY`: heavier than any vehicle can take.
 * `TIME`: no vehicle can be there in time, even alone. `NO_ROOM`: it would fit
 * alone, but the vehicles are full.
 */
export type UnassignedReason = 'UNREACHABLE' | 'CAPACITY' | 'TIME' | 'NO_ROOM';

export interface FleetResult {
  /** Vehicles with at least one stop. */
  tours: FleetTour[];
  unassigned: Array<{ stop: string; reason: UnassignedReason }>;
  unusedVehicles: string[];
  totals: {
    distanceMeters: number;
    travelSeconds: number;
    durationSeconds: number;
  };
  engine: string;
  modeFallback?: ModeFallback;
}

@Injectable()
export class FleetService {
  constructor(private readonly routing: RoutingService) {}

  async optimize(
    request: OptimizeFleetDto,
    mode: TransportMode,
  ): Promise<FleetResult> {
    checkIds('vehicles', request.vehicles);
    checkIds('stops', request.stops);

    const { points, indexOf } = distinctPoints();
    const start = request.departureTime
      ? seconds(request.departureTime)
      : Math.ceil(Date.now() / 60_000) * 60;
    const vehicles = request.vehicles.map((vehicle) => ({
      start: indexOf(vehicle.start),
      end: vehicle.openEnd ? null : indexOf(vehicle.end ?? vehicle.start),
      capacity: vehicle.capacity ?? Infinity,
      maxStops: vehicle.maxStops ?? Infinity,
      from: vehicle.availableFrom ? seconds(vehicle.availableFrom) : start,
      until: vehicle.availableUntil
        ? seconds(vehicle.availableUntil)
        : Infinity,
    }));
    const stops: FleetStop[] = request.stops.map((stop) => ({
      point: indexOf(stop),
      demand: stop.demand ?? 0,
      serviceSeconds: stop.serviceSeconds ?? 0,
      from: stop.notBefore ? seconds(stop.notBefore) : -Infinity,
      until: stop.notAfter ? seconds(stop.notAfter) : Infinity,
    }));
    if (points.length > MAX_DISTINCT_POINTS) {
      throw PublicApiError.badRequest(
        PublicErrorCode.INVALID_PARAMETER,
        `Vehicles and stops use ${points.length} different positions; the limit is ${MAX_DISTINCT_POINTS}.`,
        'stops',
      );
    }

    const [matrix, slowdown] = await Promise.all([
      this.routing.matrixOffPeak({
        origins: points,
        destinations: points,
        mode,
      }),
      this.routing.slowdownFrom(points[0], mode),
    ]);
    const problem: FleetProblem = {
      vehicles,
      stops,
      durations: matrix.durations,
      slowdown: byMinute(slowdown),
      balance: request.balance ?? false,
    };
    const solution = await solveFleet(problem);

    const tours = await Promise.all(
      solution.tours.flatMap((order, index) => {
        const vehicle = vehicles[index];
        const times = tourTimes(problem, vehicle, order);
        if (order.length === 0 || !times) return [];
        const path = [
          vehicle.start,
          ...order.map((stop) => stops[stop].point),
          ...(vehicle.end === null ? [] : [vehicle.end]),
        ];
        return this.tour(request, index, order, times, {
          path: path.map((point) => points[point]),
          distanceMeters: path
            .slice(1)
            .reduce(
              (sum, to, i) => sum + (matrix.distances[path[i]]?.[to] ?? 0),
              0,
            ),
          mode,
        });
      }),
    );

    const total = (field: keyof FleetResult['totals']) =>
      tours.reduce((sum, tour) => sum + tour[field], 0);
    return {
      tours,
      unassigned: solution.unassigned
        .sort((a, b) => a - b)
        .map((stop) => ({
          stop: request.stops[stop].id,
          reason: whyUnassigned(problem, stop),
        })),
      unusedVehicles: request.vehicles
        .filter((_, index) => solution.tours[index].length === 0)
        .map(({ id }) => id),
      totals: {
        distanceMeters: total('distanceMeters'),
        travelSeconds: total('travelSeconds'),
        durationSeconds: total('durationSeconds'),
      },
      engine: matrix.engine,
      modeFallback: matrix.modeFallback,
    };
  }

  private async tour(
    request: OptimizeFleetDto,
    vehicle: number,
    order: number[],
    times: TourTimes,
    trip: { path: RoutePoint[]; distanceMeters: number; mode: TransportMode },
  ): Promise<FleetTour> {
    const route =
      request.geometry === false
        ? null
        : await this.routing.route({ waypoints: trip.path, mode: trip.mode });
    return {
      vehicle: request.vehicles[vehicle].id,
      stops: order.map((stop, i) => ({
        stop: request.stops[stop].id,
        arrival: iso(times.arrivals[i]),
        serviceStart: iso(times.services[i]),
        departure: iso(
          times.services[i] + (request.stops[stop].serviceSeconds ?? 0),
        ),
        waitingSeconds: Math.round(times.services[i] - times.arrivals[i]),
      })),
      load: order.reduce(
        (sum, stop) => sum + (request.stops[stop].demand ?? 0),
        0,
      ),
      departure: iso(times.departure),
      end: iso(times.end),
      durationSeconds: Math.round(times.end - times.departure),
      travelSeconds: Math.round(times.travelSeconds),
      distanceMeters: trip.distanceMeters,
      geometry: route?.routes[0]?.geometry ?? null,
    };
  }
}

function whyUnassigned(problem: FleetProblem, index: number): UnassignedReason {
  const stop = problem.stops[index];
  const fits = (changes: Partial<FleetStop>) => {
    const alone = { ...problem, stops: [{ ...stop, ...changes }] };
    return problem.vehicles.some(
      (vehicle) => tourTimes(alone, vehicle, [0]) !== null,
    );
  };
  if (fits({})) return 'NO_ROOM';
  if (fits({ demand: 0 })) return 'CAPACITY';
  const linked = problem.vehicles.some(
    ({ start, end }) =>
      problem.durations[start][stop.point] !== null &&
      (end === null || problem.durations[stop.point][end] !== null),
  );
  return linked ? 'TIME' : 'UNREACHABLE';
}

/** Several vehicles often leave from one depot: it counts once. */
function distinctPoints() {
  const points: RoutePoint[] = [];
  const known = new Map<string, number>();
  return {
    points,
    indexOf: ({ latitude, longitude }: RoutePoint): number => {
      const key = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
      const index = known.get(key) ?? points.push({ latitude, longitude }) - 1;
      known.set(key, index);
      return index;
    },
  };
}

function checkIds(field: string, items: ReadonlyArray<{ id: string }>): void {
  if (new Set(items.map(({ id }) => id)).size !== items.length) {
    throw PublicApiError.badRequest(
      PublicErrorCode.INVALID_PARAMETER,
      `Two \`${field}\` share the same \`id\`.`,
      field,
    );
  }
}

/** The solver asks thousands of times, for moments of the same day. */
function byMinute(slowdown: (moment: Date) => number) {
  const known = new Map<number, number>();
  return (clock: number): number => {
    const minute = Math.floor(clock / 60);
    let factor = known.get(minute);
    if (factor === undefined) {
      factor = slowdown(new Date(minute * 60_000));
      known.set(minute, factor);
    }
    return factor;
  };
}

const seconds = (moment: string) => Date.parse(moment) / 1000;
const iso = (moment: number) =>
  new Date(Math.round(moment) * 1000).toISOString();
