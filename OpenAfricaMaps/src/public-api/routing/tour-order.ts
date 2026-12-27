import type { OptimizeRequest } from './routing-operations.types';
import { seededRandom } from './seeded-random';

/**
 * Orders the stops of a tour when some must come before others: a parcel is
 * picked up before it is delivered. The `trip` service of OSRM has no such rule.
 *
 * Up to `EXACT_LIMIT` points every order is compared. Beyond, stops are put in
 * where they cost least, then taken out and put back again and again. The random
 * draws are seeded: the same input gives the same answer.
 */
export interface TourProblem extends TourEnds {
  /** Seconds between two points, `null` when no road links them. */
  durations: Array<Array<number | null>>;
  /** `[a, b]`: `a` comes before `b`. */
  before: ReadonlyArray<readonly [number, number]>;
  /** Comes back to its start; one end at least is then held in place. */
  roundtrip: boolean;
}

/** Points held in place, `null` when any point may be there. */
export interface TourEnds {
  start: number | null;
  end: number | null;
}

/** One more point doubles the work: 13 take some 3 ms. */
const EXACT_LIMIT = 13;
const ROUNDS = 3_000;
/** Longest stretch of work between two breaths of the server. */
const SLICE_MILLISECONDS = 15;
/** Stands for a missing road: longer than any tour. */
const NO_ROAD = 1e9;

/** Same rules as `trip`: a round trip starts at the first point. */
export function tourEnds(
  request: Pick<
    OptimizeRequest,
    'waypoints' | 'roundtrip' | 'source' | 'destination'
  >,
): TourEnds {
  const endsLast = request.destination === 'last';
  const startsFirst =
    request.source === 'first' || (request.roundtrip !== false && !endsLast);
  return {
    start: startsFirst ? 0 : null,
    end: endsLast ? request.waypoints.length - 1 : null,
  };
}

/**
 * `result[a][b]`: `a` comes before `b`, by a rule or through other points. When
 * `result[a][a]` is true the rules contradict each other.
 */
export function precedence(
  count: number,
  before: TourProblem['before'],
): boolean[][] {
  const precedes = Array.from({ length: count }, () =>
    new Array<boolean>(count).fill(false),
  );
  for (const [first, then] of before) precedes[first][then] = true;
  for (let via = 0; via < count; via++) {
    for (const row of precedes) {
      if (!row[via]) continue;
      precedes[via].forEach((reached, then) => {
        if (reached) row[then] = true;
      });
    }
  }
  return precedes;
}

/** Points in the order of the tour, or `null` when no road links them all. */
export async function orderTour(
  problem: TourProblem,
): Promise<number[] | null> {
  const { durations, start, end, roundtrip } = problem;
  const points = durations.map((_, point) => point);
  const others = (held: number) => points.filter((point) => point !== held);
  const tour: Tour = {
    durations: durations.map((row) => row.map((value) => value ?? NO_ROAD)),
    // A point held at one end is a rule like the others.
    precedes: precedence(points.length, [
      ...problem.before,
      ...(start === null
        ? []
        : others(start).map((point) => [start, point] as const)),
      ...(end === null
        ? []
        : others(end).map((point) => [point, end] as const)),
    ]),
    start,
    end,
    roundtrip,
  };
  const order =
    points.length <= EXACT_LIMIT ? compareAll(tour) : await improve(tour);
  return order && length(tour, order) < NO_ROAD ? order : null;
}

interface Tour extends TourEnds {
  durations: number[][];
  precedes: boolean[][];
  roundtrip: boolean;
}

function length({ durations, roundtrip }: Tour, order: number[]): number {
  let total = roundtrip ? durations[order[order.length - 1]][order[0]] : 0;
  for (let i = 1; i < order.length; i++) {
    total += durations[order[i - 1]][order[i]];
  }
  return total;
}

/**
 * Shortest way to have visited each set of points and stand on one of them,
 * from the smallest sets to the whole tour. A set is a number, one bit a point.
 */
function compareAll(tour: Tour): number[] | null {
  const { durations, precedes, start, end, roundtrip } = tour;
  const count = durations.length;
  const all = (1 << count) - 1;
  const needed = durations.map((_, point) =>
    precedes.reduce((set, row, i) => (row[point] ? set | (1 << i) : set), 0),
  );
  const best = new Float64Array((all + 1) * count).fill(Infinity);
  const from = new Int8Array((all + 1) * count).fill(-1);
  for (let point = 0; point < count; point++) {
    if (needed[point] !== 0) continue;
    // The way back is counted here when only the last point is known.
    best[(1 << point) * count + point] =
      roundtrip && start === null && end !== null ? durations[end][point] : 0;
  }

  for (let set = 1; set < all; set++) {
    for (let at = 0; at < count; at++) {
      const soFar = best[set * count + at];
      if (soFar === Infinity) continue;
      for (let next = 0; next < count; next++) {
        const isIn = (set & (1 << next)) !== 0;
        if (isIn || (needed[next] & ~set) !== 0) continue;
        const reached = (set | (1 << next)) * count + next;
        const cost = soFar + durations[at][next];
        if (cost < best[reached]) {
          best[reached] = cost;
          from[reached] = at;
        }
      }
    }
  }

  const total = (point: number) =>
    best[all * count + point] +
    (roundtrip && start !== null ? durations[point][start] : 0);
  let at = 0;
  for (let point = 1; point < count; point++) {
    if (total(point) < total(at)) at = point;
  }
  if (total(at) === Infinity) return null;

  const order: number[] = [];
  for (let set = all; at !== -1;) {
    order.unshift(at);
    const previous = from[set * count + at];
    set &= ~(1 << at);
    at = previous;
  }
  return order;
}

async function improve(tour: Tour): Promise<number[]> {
  const { durations, precedes } = tour;
  const count = durations.length;
  const random = seededRandom(count);
  const rank = (point: number) => precedes.filter((row) => row[point]).length;

  let current: number[] = [];
  durations
    .map((_, point) => point)
    .sort((a, b) => rank(a) - rank(b))
    .forEach((point) => insert(tour, current, point));
  let currentLength = length(tour, current);
  let best = current;
  let bestLength = currentLength;

  let pause = Date.now() + SLICE_MILLISECONDS;
  for (let round = 0; round < ROUNDS; round++) {
    if (Date.now() >= pause) {
      await new Promise((resolve) => setImmediate(resolve));
      pause = Date.now() + SLICE_MILLISECONDS;
    }
    const removed = neighbours(tour, random);
    const next = current.filter((point) => !removed.includes(point));
    for (const point of removed) insert(tour, next, point);
    const nextLength = length(tour, next);
    // A longer tour is accepted at times, less and less, to leave a dead end.
    const tolerance = (bestLength / count) * 0.6 * 60 ** -(round / ROUNDS);
    if (nextLength < currentLength - tolerance * Math.log(random())) {
      current = next;
      currentLength = nextLength;
    }
    if (nextLength < bestLength) {
      best = next;
      bestLength = nextLength;
    }
  }
  return best;
}

/** Puts `point` in `order`, in place, where it costs least and breaks no rule. */
function insert(tour: Tour, order: number[], point: number): void {
  const { durations, precedes, roundtrip } = tour;
  let first = 0;
  let last = order.length;
  order.forEach((other, i) => {
    if (precedes[other][point]) first = i + 1;
    if (precedes[point][other]) last = Math.min(last, i);
  });

  let position = first;
  let lowest = Infinity;
  for (let i = first; i <= last; i++) {
    // On a round trip, the first and the last points are neighbours.
    const previous = order[i - 1] ?? (roundtrip ? order.at(-1) : undefined);
    const next = order[i] ?? (roundtrip ? order[0] : undefined);
    let cost = 0;
    if (previous !== undefined) cost += durations[previous][point];
    if (next !== undefined) cost += durations[point][next];
    if (previous !== undefined && next !== undefined) {
      cost -= durations[previous][next];
    }
    if (cost < lowest) {
      lowest = cost;
      position = i;
    }
  }
  order.splice(position, 0, point);
}

/** A point drawn at random and some of the points around it, in any order. */
function neighbours({ durations }: Tour, random: () => number): number[] {
  const count = durations.length;
  const seed = Math.floor(random() * count);
  const size = 2 + Math.floor(random() * Math.min(8, count / 2));
  return durations[seed]
    .map((duration, point) => ({
      point,
      far: point === seed ? -1 : duration * (0.6 + 0.8 * random()),
    }))
    .sort((a, b) => a.far - b.far)
    .slice(0, size)
    .map(({ point }) => ({ point, turn: random() }))
    .sort((a, b) => a.turn - b.turn)
    .map(({ point }) => point);
}
