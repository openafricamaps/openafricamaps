import type { PrismaService } from '../../prisma/prisma.service';
import { landmarkPosition, withLandmarks } from './maneuver-landmarks';
import { phraseManeuver } from './instructions';
import type { RouteManeuver } from './route-maneuver.types';
import type { RouteResult } from './routing.types';

const maneuver = (over: Partial<RouteManeuver>): RouteManeuver => ({
  type: 'turn',
  modifier: 'right',
  streetName: null,
  distanceMeters: 200,
  durationSeconds: 30,
  location: { latitude: 12.64, longitude: -8 },
  importance: 'important',
  bearingBefore: 0,
  ...over,
});

const routeOf = (...maneuvers: RouteManeuver[]): RouteResult => ({
  engine: 'osrm',
  routes: [
    {
      distanceMeters: 1,
      durationSeconds: 1,
      geometry: { type: 'LineString', coordinates: [] },
      legs: [{ distanceMeters: 1, durationSeconds: 1, maneuvers }],
    },
  ],
});

describe('landmarkPosition — cap vers le nord', () => {
  it.each([
    ['derrière : on tourne après l’avoir passé', 180, 'after'],
    ['devant : on tourne avant de l’atteindre', 0, 'before'],
    ['sur le côté : au carrefour', 90, 'at'],
  ])('%s', (_, bearing, expected) => {
    expect(landmarkPosition(30, bearing, 0)).toBe(expected);
  });

  it('ne tranche pas quand le cap est inconnu', () => {
    expect(landmarkPosition(30, 180, undefined)).toBe('at');
  });
});

describe('withLandmarks', () => {
  const queryRaw = jest.fn();
  const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
  beforeEach(() => queryRaw.mockReset());

  it('nomme un repère aux seuls virages sans nom de rue', async () => {
    queryRaw.mockResolvedValue([
      {
        i: 0,
        id: 'n1',
        name: 'Pharmacie X',
        category: 'pharmacie',
        distance: 25,
        bearing: 180,
      },
    ]);

    const result = await withLandmarks(
      prisma,
      routeOf(
        maneuver({ streetName: 'Rue 14' }),
        maneuver({}),
        maneuver({ type: 'arrive' }),
      ),
    );

    const [named, unnamed, arrival] = result.routes[0].legs[0].maneuvers;
    expect(named.landmark).toBeUndefined();
    expect(arrival.landmark).toBeUndefined();
    expect(unnamed.landmark).toMatchObject({ id: 'n1', position: 'after' });
    expect(phraseManeuver(unnamed)).toEqual({
      text: 'Dans 200 mètres, tu tournes à droite après Pharmacie X',
      voice: 'tu tournes à droite après Pharmacie X',
    });
  });

  it('n’interroge pas la base quand toutes les rues sont nommées', async () => {
    await withLandmarks(prisma, routeOf(maneuver({ streetName: 'Rue 14' })));
    expect(queryRaw).not.toHaveBeenCalled();
  });
});
