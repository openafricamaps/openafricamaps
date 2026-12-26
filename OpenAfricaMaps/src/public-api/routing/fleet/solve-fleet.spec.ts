import { solveFleet, tourTimes, type FleetProblem } from './solve-fleet';

/** Points on a grid, one minute per step, along the axes. */
function grid(points: Array<[number, number]>): number[][] {
  return points.map(([x, y]) =>
    points.map(([u, v]) => (Math.abs(x - u) + Math.abs(y - v)) * 60),
  );
}
const van = {
  start: 0,
  end: 0,
  capacity: Infinity,
  maxStops: Infinity,
  from: 0,
  until: Infinity,
};
const stop = (point: number) => ({
  point,
  demand: 1,
  serviceSeconds: 0,
  from: 0,
  until: Infinity,
});
/** Depot in the middle, three stops on each side. */
const TWO_SIDES = grid([
  [0, 0],
  [10, 0],
  [11, 0],
  [12, 0],
  [-10, 0],
  [-11, 0],
  [-12, 0],
]);
const problem = (changes: Partial<FleetProblem>): FleetProblem => ({
  vehicles: [van, van],
  stops: [1, 2, 3, 4, 5, 6].map(stop),
  durations: TWO_SIDES,
  balance: false,
  ...changes,
});
const sides = (tours: number[][]) =>
  tours.map((tour) => [...tour].sort().join()).sort();

describe('solveFleet', () => {
  it('gives each side to one vehicle when capacity allows three stops', async () => {
    const vehicles = [
      { ...van, capacity: 3 },
      { ...van, capacity: 3 },
    ];
    const { tours, unassigned } = await solveFleet(problem({ vehicles }));
    expect(sides(tours)).toEqual(['0,1,2', '3,4,5']);
    expect(unassigned).toEqual([]);
  });

  it('shares the work when asked to balance', async () => {
    const { tours } = await solveFleet(problem({ balance: true }));
    expect(sides(tours)).toEqual(['0,1,2', '3,4,5']);
  });

  it('respects time windows, even against the shortest path', async () => {
    const stops = [1, 2, 3].map(stop);
    stops[0] = { ...stops[0], from: 3600 };
    const { tours } = await solveFleet(problem({ vehicles: [van], stops }));
    expect(tours[0].at(-1)).toBe(0);
  });

  it('leaves out what does not fit, and only that', async () => {
    const stops = [1, 2, 3].map(stop);
    stops[1] = { ...stops[1], demand: 9 };
    const { tours, unassigned } = await solveFleet(
      problem({ vehicles: [{ ...van, capacity: 5 }], stops }),
    );
    expect([sides(tours), unassigned]).toEqual([['0,2'], [1]]);
  });

  it('never sends a vehicle where no road leads', async () => {
    const durations: FleetProblem['durations'] = TWO_SIDES.map((row) =>
      row.map((value, to) => (to === 3 ? null : value)),
    );
    const { unassigned } = await solveFleet(problem({ durations }));
    expect(unassigned).toEqual([2]);
  });

  it('gives the same answer twice, and finds the known best tour', async () => {
    // A ring around the depot: the best tour follows it, 40 steps long.
    const ring: Array<[number, number]> = [[0, 0]];
    for (let i = 0; i < 10; i++) {
      ring.push([i, 0], [10, i], [10 - i, 10], [0, 10 - i]);
    }
    const points = ring.slice(0, 1).concat(ring.slice(2));
    const input = problem({
      vehicles: [van],
      stops: points.slice(1).map((_, i) => stop(i + 1)),
      durations: grid(points),
    });
    const [first, second] = [await solveFleet(input), await solveFleet(input)];
    expect(second).toEqual(first);
    expect(tourTimes(input, van, first.tours[0])!.travelSeconds).toBe(40 * 60);
  }, 15_000);
});

describe('tourTimes', () => {
  it('waits for a window to open and counts the service', () => {
    const stops = [{ ...stop(1), from: 900, serviceSeconds: 120 }];
    expect(
      tourTimes({ stops, durations: TWO_SIDES }, { ...van, from: 60 }, [0]),
    ).toEqual({
      arrivals: [660],
      services: [900],
      departure: 60,
      end: 1620,
      travelSeconds: 1200,
    });
  });
});
