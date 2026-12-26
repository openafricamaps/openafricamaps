/**
 * Shares stops between vehicles and orders each tour.
 *
 * Stops are first inserted one by one where they cost least, the ones with the
 * fewest good options first. Then neighbouring stops are taken out and put
 * back again and again, keeping what is better. The random draws are seeded: the
 * same input gives the same answer, unless the time runs out first.
 *
 * Times are in seconds, on any common clock. `durations[i][j]` is `null` when
 * no road links two points.
 */
export interface FleetVehicle {
  start: number;
  /** `null`: the tour ends at its last stop. */
  end: number | null;
  capacity: number;
  maxStops: number;
  from: number;
  until: number;
}

export interface FleetStop {
  point: number;
  demand: number;
  serviceSeconds: number;
  from: number;
  until: number;
}

export interface FleetProblem {
  vehicles: FleetVehicle[];
  stops: FleetStop[];
  durations: Array<Array<number | null>>;
  /** Shortens the longest tour rather than the sum of all. */
  balance: boolean;
}

export interface FleetSolution {
  /** Stops of each vehicle, in order. */
  tours: number[][];
  unassigned: number[];
}

export interface TourTimes {
  arrivals: number[];
  /** Start of the service, after waiting for the window to open. */
  services: number[];
  departure: number;
  end: number;
  travelSeconds: number;
}

/** More than any detour: a stop is only left out when it fits nowhere. */
const UNSERVED = 1e7;
const MAX_ROUNDS = 2_000;
const MAX_MILLISECONDS = 1_500;
/** Longest stretch of work between two breaths of the server. */
const SLICE_MILLISECONDS = 15;

export async function solveFleet(
  problem: FleetProblem,
): Promise<FleetSolution> {
  const random = seededRandom(problem.stops.length);
  const tours: number[][] = problem.vehicles.map(() => []);
  let best: FleetSolution = {
    tours,
    unassigned: insertAll(
      problem,
      tours,
      problem.stops.map((_, stop) => stop),
    ),
  };
  let bestCost = totalCost(problem, best);
  let current = best;
  let currentCost = bestCost;

  const deadline = Date.now() + MAX_MILLISECONDS;
  let pause = Date.now() + SLICE_MILLISECONDS;
  const rounds = problem.stops.length > 1 ? MAX_ROUNDS : 0;
  for (let round = 0; round < rounds; round++) {
    if (Date.now() >= pause) {
      if (Date.now() >= deadline) break;
      await new Promise((resolve) => setImmediate(resolve));
      pause = Date.now() + SLICE_MILLISECONDS;
    }
    const next = removeSome(problem, current, random);
    next.unassigned = insertAll(problem, next.tours, next.unassigned);
    const cost = totalCost(problem, next);
    // Slightly worse is accepted early on, to leave a dead end.
    const tolerance = bestCost * 0.02 * (1 - round / rounds);
    if (cost <= currentCost || cost < bestCost + tolerance * random()) {
      current = next;
      currentCost = cost;
    }
    if (cost < bestCost) {
      best = next;
      bestCost = cost;
    }
  }
  return best;
}

/** Times of a tour, or `null` when it breaks a rule. */
export function tourTimes(
  { stops, durations }: Pick<FleetProblem, 'stops' | 'durations'>,
  vehicle: FleetVehicle,
  tour: readonly number[],
): TourTimes | null {
  if (tour.length > vehicle.maxStops) return null;
  const arrivals: number[] = [];
  const services: number[] = [];
  let at = vehicle.start;
  let clock = vehicle.from;
  let load = 0;
  let travelSeconds = 0;
  for (const index of tour) {
    const stop = stops[index];
    const travel = durations[at][stop.point];
    load += stop.demand;
    if (travel === null || load > vehicle.capacity) return null;
    travelSeconds += travel;
    clock += travel;
    arrivals.push(clock);
    clock = Math.max(clock, stop.from);
    if (clock > stop.until) return null;
    services.push(clock);
    clock += stop.serviceSeconds;
    at = stop.point;
  }
  if (vehicle.end !== null && tour.length > 0) {
    const back = durations[at][vehicle.end];
    if (back === null) return null;
    travelSeconds += back;
    clock += back;
  }
  if (clock > vehicle.until) return null;
  return {
    arrivals,
    services,
    departure: vehicle.from,
    end: clock,
    travelSeconds,
  };
}

function tourCost(
  problem: FleetProblem,
  vehicle: number,
  tour: readonly number[],
): number {
  if (tour.length === 0) return 0;
  const times = tourTimes(problem, problem.vehicles[vehicle], tour);
  if (!times) return Infinity;
  const length = times.end - times.departure;
  // Squares: an hour more weighs heavier on a tour that is already long.
  return problem.balance ? length ** 2 / 3600 : times.travelSeconds + length;
}

function totalCost(problem: FleetProblem, solution: FleetSolution): number {
  return solution.tours.reduce(
    (sum, tour, vehicle) => sum + tourCost(problem, vehicle, tour),
    solution.unassigned.length * UNSERVED,
  );
}

/** Inserts `pending` into `tours`, in place. Returns those that fit nowhere. */
function insertAll(
  problem: FleetProblem,
  tours: number[][],
  pending: readonly number[],
): number[] {
  const left = new Set(pending);
  const costs = tours.map((tour, vehicle) => tourCost(problem, vehicle, tour));
  // Best place of each stop in each tour; only one tour changes at a time.
  const options = new Map(
    pending.map((stop) => [
      stop,
      tours.map((tour, vehicle) =>
        bestPlace(problem, vehicle, tour, costs[vehicle], stop),
      ),
    ]),
  );

  while (left.size > 0) {
    let chosen: { stop: number; vehicle: number; position: number } | null =
      null;
    let highestRegret = -Infinity;
    for (const stop of left) {
      let [first, second] = [Infinity, Infinity];
      let vehicle = -1;
      options.get(stop)!.forEach(({ cost }, index) => {
        if (cost < first) {
          [first, second, vehicle] = [cost, first, index];
        } else if (cost < second) {
          second = cost;
        }
      });
      if (vehicle === -1) continue;
      // What waiting would cost: a single option left comes first.
      const regret = (second === Infinity ? UNSERVED : second) - first;
      if (regret > highestRegret) {
        highestRegret = regret;
        const { position } = options.get(stop)![vehicle];
        chosen = { stop, vehicle, position };
      }
    }
    if (!chosen) break;
    const { stop, vehicle, position } = chosen;
    tours[vehicle].splice(position, 0, stop);
    costs[vehicle] = tourCost(problem, vehicle, tours[vehicle]);
    left.delete(stop);
    for (const other of left) {
      options.get(other)![vehicle] = bestPlace(
        problem,
        vehicle,
        tours[vehicle],
        costs[vehicle],
        other,
      );
    }
  }
  return [...left];
}

function bestPlace(
  problem: FleetProblem,
  vehicle: number,
  tour: readonly number[],
  currentCost: number,
  stop: number,
): { cost: number; position: number } {
  const best = { cost: Infinity, position: 0 };
  for (let position = 0; position <= tour.length; position++) {
    const candidate = [
      ...tour.slice(0, position),
      stop,
      ...tour.slice(position),
    ];
    const cost = tourCost(problem, vehicle, candidate) - currentCost;
    if (cost < best.cost) Object.assign(best, { cost, position });
  }
  return best;
}

/** Takes out a stop drawn at random and some of its neighbours. */
function removeSome(
  problem: FleetProblem,
  { tours, unassigned }: FleetSolution,
  random: () => number,
): FleetSolution {
  const { stops, durations } = problem;
  const assigned = tours.flat();
  if (assigned.length === 0) {
    return { tours: tours.map((tour) => [...tour]), unassigned };
  }
  const seed = assigned[Math.floor(random() * assigned.length)];
  const count = Math.min(
    assigned.length,
    2 + Math.floor(random() * Math.min(12, assigned.length / 2)),
  );
  const distance = (stop: number) =>
    (durations[stops[seed].point][stops[stop].point] ?? UNSERVED) *
    (0.6 + 0.8 * random());
  const removed = new Set(
    assigned
      .map((stop) => ({ stop, far: stop === seed ? -1 : distance(stop) }))
      .sort((a, b) => a.far - b.far)
      .slice(0, count)
      .map(({ stop }) => stop),
  );
  return {
    tours: tours.map((tour) => tour.filter((stop) => !removed.has(stop))),
    unassigned: [...unassigned, ...removed],
  };
}

function seededRandom(seed: number): () => number {
  let state = seed + 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
