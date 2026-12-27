import { PublicErrorCode } from '../../public-api.errors';
import type { RoutingService } from '../../routing/routing.service';
import { PublicOptimizeController } from './optimize.controller';

const WAYPOINTS = [
  { latitude: 12.664, longitude: -7.984 },
  { latitude: 12.6231, longitude: -7.9966 },
  { latitude: 12.6642, longitude: -7.9841 },
];

describe('PublicOptimizeController — ordre imposé', () => {
  const optimize = jest.fn(() => Promise.resolve({ waypointOrder: [0, 1, 2] }));
  const controller = new PublicOptimizeController({
    optimize,
  } as unknown as RoutingService);
  const post = (body: object) =>
    controller.post({ waypoints: WAYPOINTS, ...body });

  beforeEach(() => optimize.mockClear());

  it('transmet les paires au moteur, en POST comme en GET', async () => {
    await post({ before: [[1, 2]] });
    await controller.get({
      waypoints: WAYPOINTS.map((w) => `${w.latitude},${w.longitude}`).join(';'),
      roundtrip: 'false',
      before: '1,2; 0,2',
    });

    expect(optimize).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ before: [[1, 2]] }),
    );
    expect(optimize).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        before: [
          [1, 2],
          [0, 2],
        ],
      }),
    );
  });

  it('n’ajoute rien aux demandes qui n’imposent pas d’ordre', async () => {
    await post({});
    await post({ before: null });

    for (const [request] of optimize.mock.calls as unknown as object[][]) {
      expect(request).toMatchObject({ before: undefined });
    }
  });

  it.each([
    ['un indice inconnu', { before: [[1, 3]] }, 'from 0 to 2'],
    ['un indice négatif', { before: [[-1, 1]] }, 'before[0]'],
    ['trois indices', { before: [[0, 1, 2]] }, 'before[0]'],
    ['un texte dans le corps', { before: [['1', '2']] }, 'before[0]'],
    ['autre chose qu’une liste', { before: { 1: 2 } }, 'list of pairs'],
    ['un point avant lui-même', { before: [[1, 1]] }, 'contradicts itself'],
    [
      'des règles qui se contredisent',
      {
        before: [
          [0, 1],
          [1, 2],
          [2, 1],
        ],
      },
      'contradicts itself',
    ],
    ['un point avant le départ d’une boucle', { before: [[1, 0]] }, 'round'],
    [
      'un point avant le départ',
      { before: [[1, 0]], source: 'first', roundtrip: false },
      'starts the tour',
    ],
    [
      'un point après l’arrivée',
      { before: [[2, 1]], destination: 'last' },
      'last stop',
    ],
  ])('refuse %s', async (_, body, message) => {
    await expect(post(body)).rejects.toMatchObject({
      code: PublicErrorCode.INVALID_PARAMETER,
      message: expect.stringContaining(message) as string,
    });
    expect(optimize).not.toHaveBeenCalled();
  });

  it('refuse une paire incomplète dans une adresse', async () => {
    const waypoints = '12.664,-7.984;12.6231,-7.9966';
    await expect(
      controller.get({ waypoints, before: '1,' }),
    ).rejects.toMatchObject({ code: PublicErrorCode.INVALID_PARAMETER });
  });

  it('accepte un autre départ quand la tournée est ouverte', async () => {
    await post({ before: [[1, 0]], roundtrip: false });
    expect(optimize).toHaveBeenCalled();
  });
});
