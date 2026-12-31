import { PublicErrorCode } from '../public-api.errors';
import { parseRoute } from './route-line';

const line = (...coordinates: unknown[]) => ({
  type: 'LineString',
  coordinates,
});

describe('parseRoute', () => {
  it('gives the points, from Cape Town to Cairo too', () => {
    const across = [
      [18.42, -33.92],
      [31.24, 30.04],
    ];
    expect(parseRoute(line(...across))).toEqual(across);
  });

  it('refuses what is not a line of 2 to 1000 points', () => {
    for (const route of [
      { type: 'Point', coordinates: [0, 0] },
      line([0, 0]),
      line(...Array.from({ length: 1001 }, () => [0, 0])),
    ]) {
      expect(() => parseRoute(route)).toThrow(/2 to 1000/);
    }
  });

  it('refuses a point that is not on Earth', () => {
    for (const point of [[181, 0], [0, -91], ['x', 0], [0], null, [1e300, 0]]) {
      expect(() => parseRoute(line([0, 0], point))).toThrow(
        expect.objectContaining({
          code: PublicErrorCode.INVALID_COORDINATES,
        }) as Error,
      );
    }
  });

  it('refuses a line too long, which PostGIS may be unable to draw', () => {
    expect(() => parseRoute(line([0, 0], [180, 0]))).toThrow(/15000 km/);
    const zigzag = Array.from({ length: 1000 }, (_, i) => [(i % 2) * 10, 0]);
    expect(() => parseRoute(line(...zigzag))).toThrow(/15000 km/);
  });
});
