import type { RoutingService } from '../routing.service';
import type { MatrixRequest } from '../routing-operations.types';
import { FleetService } from './fleet.service';

/** One minute per hundredth of a degree; nothing leads east of -7. */
const matrix = ({ origins, destinations }: MatrixRequest) => {
  const durations = origins.map((a) =>
    destinations.map((b) =>
      Math.max(a.longitude, b.longitude) > -7
        ? null
        : Math.round(
            (Math.abs(a.latitude - b.latitude) +
              Math.abs(a.longitude - b.longitude)) *
              6000,
          ),
    ),
  );
  return Promise.resolve({ durations, distances: durations, engine: 'test' });
};
const LINE = { type: 'LineString', coordinates: [] };
const route = jest.fn().mockResolvedValue({ routes: [{ geometry: LINE }] });
/** Everything is twice as long until 08:15. */
const RUSH_ENDS = Date.parse('2026-12-24T08:15:00Z');
const slowdownFrom = jest.fn().mockResolvedValue(() => 1);
const service = new FleetService({
  matrixOffPeak: jest.fn(matrix),
  slowdownFrom,
  route,
} as unknown as RoutingService);

const start = { latitude: 12, longitude: -8 };
const at = (id: string, longitude: number, more = {}) => ({
  id,
  latitude: 12,
  longitude,
  ...more,
});
const departureTime = '2026-12-24T08:00:00Z';

describe('FleetService', () => {
  it('lengthens only the legs that start at rush hour', async () => {
    slowdownFrom.mockResolvedValueOnce((moment: Date) =>
      moment.getTime() < RUSH_ENDS ? 2 : 1,
    );
    const { tours } = await service.optimize(
      {
        departureTime,
        vehicles: [{ id: 'awa', start }],
        stops: [at('one', -7.9)],
      },
      'driving',
    );
    // Ten minutes each way: twenty on the way out, ten on the way back.
    expect(tours[0].stops[0].arrival).toBe('2026-12-24T08:20:00.000Z');
    expect(tours[0].end).toBe('2026-12-24T08:30:00.000Z');
    expect(tours[0].travelSeconds).toBe(1800);
  });

  it('gives the time of each stop, the wait and the totals', async () => {
    const result = await service.optimize(
      {
        departureTime,
        vehicles: [
          { id: 'awa', start },
          { id: 'moussa', start },
        ],
        stops: [
          at('one', -7.9, {
            demand: 2,
            serviceSeconds: 60,
            notBefore: '2026-12-24T08:15:00Z',
          }),
        ],
      },
      'driving',
    );
    expect(result).toMatchObject({
      tours: [
        {
          vehicle: 'awa',
          load: 2,
          stops: [
            {
              stop: 'one',
              arrival: '2026-12-24T08:10:00.000Z',
              serviceStart: '2026-12-24T08:15:00.000Z',
              departure: '2026-12-24T08:16:00.000Z',
              waitingSeconds: 300,
            },
          ],
          end: '2026-12-24T08:26:00.000Z',
          travelSeconds: 1200,
          geometry: LINE,
        },
      ],
      unassigned: [],
      unusedVehicles: ['moussa'],
      totals: { travelSeconds: 1200, durationSeconds: 1560 },
    });
  });

  it('says why a stop is left out', async () => {
    const { unassigned } = await service.optimize(
      {
        departureTime,
        geometry: false,
        vehicles: [{ id: 'awa', start, capacity: 5, maxStops: 1 }],
        stops: [
          at('close', -7.99),
          at('no road', -6),
          at('heavy', -7.98, { demand: 9 }),
          at('late', -7.9, { notAfter: '2026-12-24T08:01:00Z' }),
          at('one too many', -7.97),
        ],
      },
      'driving',
    );
    expect(unassigned).toEqual([
      { stop: 'no road', reason: 'UNREACHABLE' },
      { stop: 'heavy', reason: 'CAPACITY' },
      { stop: 'late', reason: 'TIME' },
      { stop: 'one too many', reason: 'NO_ROOM' },
    ]);
  });

  it('refuses two stops with the same id', async () => {
    await expect(
      service.optimize(
        { vehicles: [{ id: 'awa', start }], stops: [at('a', -8), at('a', -7)] },
        'driving',
      ),
    ).rejects.toThrow('share the same `id`');
  });
});
