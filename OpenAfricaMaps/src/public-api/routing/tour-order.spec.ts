import { seededRandom } from './seeded-random';
import { orderTour, tourEnds, type TourProblem } from './tour-order';

type Rules = Partial<Omit<TourProblem, 'durations'>>;

const FREE = { before: [], start: null, end: null, roundtrip: false };

/** One-way streets: going and coming back do not take the same time. */
function city(count: number, seed = 1): number[][] {
  const random = seededRandom(seed);
  const points = Array.from({ length: count }, () => [random(), random()]);
  return points.map(([x, y], from) =>
    points.map(([toX, toY], to) =>
      from === to
        ? 0
        : Math.round(1000 * Math.hypot(x - toX, y - toY) + 300 * random()),
    ),
  );
}

const line = (count: number) =>
  Array.from({ length: count }, (_, a) =>
    Array.from({ length: count }, (__, b) => Math.abs(a - b) * 60),
  );

function lengthOf(durations: number[][], order: number[], roundtrip = false) {
  const path = roundtrip ? [...order, order[0]] : order;
  return path.slice(1).reduce((sum, to, i) => sum + durations[path[i]][to], 0);
}

function follows(order: number[], { before = [], start, end }: Rules) {
  return (
    before.every(([a, b]) => order.indexOf(a) < order.indexOf(b)) &&
    (start == null || order[0] === start) &&
    (end == null || order.at(-1) === end)
  );
}

function everyOrder(points: number[]): number[][] {
  if (points.length < 2) return [points];
  return points.flatMap((point) =>
    everyOrder(points.filter((other) => other !== point)).map((rest) => [
      point,
      ...rest,
    ]),
  );
}

describe('orderTour', () => {
  it('passe par le retrait avant la livraison', async () => {
    // Le livreur part de 0 ; la livraison (2) est à sa porte, le retrait (1) loin.
    const durations = [
      [0, 600, 10],
      [600, 0, 600],
      [10, 600, 0],
    ];
    const tour = { ...FREE, durations, start: 0 };

    expect(await orderTour(tour)).toEqual([0, 2, 1]);
    expect(await orderTour({ ...tour, before: [[1, 2]] })).toEqual([0, 1, 2]);
  });

  const cases: Array<[string, Rules]> = [
    ['sans rien d’imposé', {}],
    ['avec un départ', { start: 0 }],
    ['avec une arrivée', { end: 5 }],
    ['avec un départ et une arrivée', { start: 0, end: 5 }],
    ['en boucle', { start: 0, roundtrip: true }],
    ['en boucle, l’arrivée seule imposée', { end: 5, roundtrip: true }],
    ['en boucle, les deux imposés', { start: 0, end: 5, roundtrip: true }],
  ];
  it.each(cases)('trouve l’ordre le plus court %s', async (_, ends) => {
    const before = [
      [3, 1],
      [4, 2],
    ] as const;
    for (const seed of [1, 2, 3, 4, 5]) {
      const durations = city(6, seed);
      const rules = { ...FREE, ...ends, before };
      const shortest = Math.min(
        ...everyOrder([0, 1, 2, 3, 4, 5])
          .filter((order) => follows(order, rules))
          .map((order) => lengthOf(durations, order, rules.roundtrip)),
      );

      const order = (await orderTour({ ...rules, durations }))!;

      expect(follows(order, rules)).toBe(true);
      expect(lengthOf(durations, order, rules.roundtrip)).toBe(shortest);
    }
  });

  it('tient les règles des longues tournées', async () => {
    // 24 retraits et leurs livraisons : trop pour comparer tous les ordres.
    const before = Array.from(
      { length: 24 },
      (_, i) => [2 * i + 1, 2 * i + 2] as const,
    );
    for (const ends of [
      { start: 0 },
      { start: 0, roundtrip: true },
      { end: 49, roundtrip: true },
      {},
    ]) {
      const rules = { ...FREE, ...ends, before };
      const order = (await orderTour({ ...rules, durations: city(50) }))!;

      expect([...order].sort((a, b) => a - b)).toEqual(
        Array.from({ length: 50 }, (_, point) => point),
      );
      expect(follows(order, rules)).toBe(true);
    }
  });

  it('trouve le plus court des longues tournées quand il est connu', async () => {
    // Des points en ligne, à prendre dans l'ordre : un seul passage suffit.
    const before = [
      [3, 9],
      [12, 20],
      [5, 28],
    ] as const;
    const durations = line(30);

    const order = await orderTour({ ...FREE, durations, start: 0, before });

    expect(order).toEqual(durations.map((_, point) => point));
  });

  it('rend le même ordre à chaque appel', async () => {
    const tour = {
      ...FREE,
      durations: city(30),
      start: 0,
      before: [[7, 3]] as const,
    };
    expect(await orderTour(tour)).toEqual(await orderTour(tour));
  });

  it.each([4, 20])(
    'dit quand aucune route ne relie %i points',
    async (count) => {
      const durations: Array<Array<number | null>> = line(count);
      // Le point 2 n'est relié à aucun autre.
      durations.forEach((row, from) => {
        if (from !== 2) row[2] = null;
      });
      durations[2] = durations[2].map((value, to) => (to === 2 ? value : null));

      expect(
        await orderTour({ ...FREE, durations, start: 0, before: [[1, 2]] }),
      ).toBeNull();
    },
  );
});

describe('tourEnds', () => {
  const waypoints = [0, 1, 2].map((i) => ({ latitude: i, longitude: i }));

  it('suit les règles de la tournée sans ordre imposé', () => {
    // Une boucle part du premier point, sauf si seule son arrivée est fixée.
    expect(tourEnds({ waypoints })).toEqual({ start: 0, end: null });
    expect(tourEnds({ waypoints, destination: 'last' })).toEqual({
      start: null,
      end: 2,
    });
    expect(tourEnds({ waypoints, roundtrip: false })).toEqual({
      start: null,
      end: null,
    });
    expect(
      tourEnds({
        waypoints,
        roundtrip: false,
        source: 'first',
        destination: 'last',
      }),
    ).toEqual({ start: 0, end: 2 });
  });
});
