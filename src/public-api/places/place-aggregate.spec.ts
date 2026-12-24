import { parseAggregateZone } from './place-aggregate.query';

const SQUARE = [
  [-8.1, 12.5],
  [-7.9, 12.5],
  [-7.9, 12.7],
  [-8.1, 12.5],
];
const polygon = (...coordinates: unknown[]) => ({
  polygon: { type: 'Polygon' as const, coordinates },
});

describe('parseAggregateZone', () => {
  it('accepts a polygon, or a center with a default radius', () => {
    expect(parseAggregateZone(polygon(SQUARE))).toEqual({
      kind: 'polygon',
      rings: [SQUARE],
    });
    expect(
      parseAggregateZone({ center: { latitude: 12.6, longitude: -8 } }),
    ).toMatchObject({ kind: 'circle', radiusMeters: 5000 });
  });

  it.each([
    ['no zone', {}],
    [
      'two zones',
      { ...polygon(SQUARE), center: { latitude: 12.6, longitude: -8 } },
    ],
    ['an open ring', polygon(SQUARE.slice(0, 3).concat([[-8, 12.6]]))],
    ['too few points', polygon(SQUARE.slice(0, 3))],
    ['text coordinates', polygon([...SQUARE.slice(0, 3), ['-8.1', '12.5']])],
    ['out-of-range coordinates', polygon([[200, 0], ...SQUARE.slice(1)])],
    [
      'too many points',
      polygon([...Array.from({ length: 1000 }, () => [-8.1, 12.5]), SQUARE[0]]),
    ],
  ])('refuses %s', (_, body) => {
    expect(() => parseAggregateZone(body)).toThrow();
  });
});
