import { OsrmRoutingProvider } from './osrm.provider';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

/**
 * Les deux services ajoutés au moteur : la matrice et le recalage.
 *
 * Testés sans réseau. Ce qui compte est le CONTRAT — ce qu'on demande à OSRM,
 * et ce qui en ressort une fois traduit au format OpenAfricaMaps. Aucun type OSRM ne doit
 * franchir cette frontière, et ces tests le vérifient en n'en nommant aucun.
 */

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const BAMAKO = { latitude: 12.6392, longitude: -8.0028 };
const KALABAN = { latitude: 12.5906, longitude: -7.9592 };

describe('OsrmRoutingProvider — matrice et recalage', () => {
  const originalEnv = { ...process.env };
  let fetchMock: jest.Mock;
  let provider: OsrmRoutingProvider;

  beforeEach(() => {
    // Un seul miroir : la bascule est déjà couverte par le service, et deux
    // miroirs rendraient l'ordre des appels ambigu.
    process.env.OSRM_BASE_URL = 'https://osrm.test';
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    provider = new OsrmRoutingProvider();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  function calledUrl(index = 0): URL {
    const calls = fetchMock.mock.calls as Array<[string]>;
    return new URL(calls[index][0]);
  }

  describe('matrix', () => {
    it('demande les bons indices de sources et de destinations', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({
          code: 'Ok',
          durations: [[0, 100]],
          distances: [[0, 1000]],
        }),
      );

      await provider.matrix({
        origins: [BAMAKO],
        destinations: [KALABAN],
        mode: 'driving',
      });

      const url = calledUrl();
      expect(url.pathname).toContain('/table/v1/driving/');
      // OSRM n'accepte qu'UNE liste de coordonnées : origines d'abord, puis
      // destinations, et les indices suivent cet ordre.
      expect(url.searchParams.get('sources')).toBe('0');
      expect(url.searchParams.get('destinations')).toBe('1');
      expect(url.searchParams.get('annotations')).toBe('duration,distance');
    });

    it('preserves calibrated OSRM duration and falls back when missing', async () => {
      // 10 km on an urban road (1286 s) vs expressway (300 s) must stay distinct!
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ code: 'Ok', durations: [[300]], distances: [[10000]] }),
      );
      const highway = await provider.matrix({
        origins: [BAMAKO],
        destinations: [KALABAN],
        mode: 'driving',
      });
      expect(highway.durations[0][0]).toBe(300);
      expect(highway.distances[0][0]).toBe(10000);

      // Missing/zero duration for a non-zero distance falls back to West-African average speed.
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ code: 'Ok', durations: [[0]], distances: [[10000]] }),
      );
      const fallback = await provider.matrix({
        origins: [BAMAKO],
        destinations: [KALABAN],
        mode: 'driving',
      });
      expect(fallback.durations[0][0]).toBe(1286);

      // OAM_ETA_FACTOR scales OSRM duration cleanly.
      process.env.OAM_ETA_FACTOR = '1.2';
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ code: 'Ok', durations: [[1000]], distances: [[10000]] }),
      );
      const scaled = await provider.matrix({
        origins: [BAMAKO],
        destinations: [KALABAN],
        mode: 'driving',
      });
      expect(scaled.durations[0][0]).toBe(1200);
    });

    it('distingue « aucun chemin » de « même point »', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({
          code: 'Ok',
          durations: [[0, null]],
          distances: [[0, null]],
        }),
      );

      const result = await provider.matrix({
        origins: [BAMAKO],
        destinations: [BAMAKO, KALABAN],
        mode: 'driving',
      });

      // Zéro veut dire « déjà sur place ». `null` veut dire « injoignable ».
      // Les confondre ferait afficher « 0 min » pour un trajet impossible.
      expect(result.durations[0][0]).toBe(0);
      expect(result.durations[0][1]).toBeNull();
    });
  });

  describe('points far from every road', () => {
    const luanda = { latitude: -8.839, longitude: 13.2894 };
    const huambo = { latitude: -12.7761, longitude: 15.7392 };

    it('says that there are no routes there, instead of a trip of 0 km', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ code: 'NoSegment' }, 400));
      await expect(
        provider.route({
          waypoints: [luanda, huambo],
          mode: 'driving',
        }),
      ).rejects.toMatchObject({
        code: 'NO_ROUTE_FOUND',
        message: expect.stringContaining('50 km') as string,
      });
      expect(calledUrl().searchParams.get('radiuses')).toBe('50000;50000');
    });

    it('limits every point of a matrix', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ code: 'NoSegment' }, 400));
      await expect(
        provider.matrix({
          origins: [luanda],
          destinations: [huambo, luanda],
          mode: 'driving',
        }),
      ).rejects.toMatchObject({ code: 'NO_ROUTE_FOUND' });
      expect(calledUrl().searchParams.get('radiuses')).toBe(
        '50000;50000;50000',
      );
    });

    it('limits the centre of an isochrone, and not its samples', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ code: 'NoSegment' }, 400));
      await expect(
        provider.isochrone({
          center: luanda,
          contourMinutes: [10],
          mode: 'driving',
        }),
      ).rejects.toMatchObject({ code: 'NO_ROUTE_FOUND' });
      const radiuses = calledUrl().searchParams.get('radiuses')!.split(';');
      expect(radiuses[0]).toBe('50000');
      expect(new Set(radiuses.slice(1))).toEqual(new Set(['unlimited']));
    });
  });

  describe('match', () => {
    const MATCH_PAYLOAD = {
      code: 'Ok',
      matchings: [
        {
          distance: 201.4,
          confidence: 0.82,
          geometry: {
            coordinates: [
              [-8.0028, 12.6392],
              [-8.0035, 12.6398],
            ],
          },
        },
      ],
      tracepoints: [
        { location: [-8.0028, 12.6392], distance: 12.7, name: 'Rue de Dakar' },
        null,
        { location: [-8.0035, 12.6398], distance: 4.2, name: '' },
      ],
    };

    it('réunit tous les segments quand le moteur coupe la trace', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({
          ...MATCH_PAYLOAD,
          matchings: [
            {
              distance: 300,
              confidence: 0.9,
              geometry: {
                coordinates: [
                  [-8.0, 12.6],
                  [-8.01, 12.61],
                ],
              },
            },
            {
              distance: 100,
              confidence: 0.5,
              geometry: {
                coordinates: [
                  [-8.03, 12.63],
                  [-8.04, 12.64],
                ],
              },
            },
          ],
        }),
      );

      const result = await provider.match({
        mode: 'driving',
        path: [BAMAKO, KALABAN],
      });

      expect(result.distanceMeters).toBe(400);
      expect(result.geometry.coordinates).toHaveLength(4);
      expect(result.segments.map((s) => s.distanceMeters)).toEqual([300, 100]);
      // Pondérée par la distance : (0,9 × 300 + 0,5 × 100) / 400.
      expect(result.confidence).toBeCloseTo(0.8, 5);
    });

    it('transmet les horodatages quand la trace en porte', async () => {
      fetchMock.mockResolvedValue(jsonResponse(MATCH_PAYLOAD));

      await provider.match({
        mode: 'driving',
        path: [
          { ...BAMAKO, timestamp: 1757000000 },
          { ...KALABAN, timestamp: 1757000030 },
        ],
      });

      // Les temps permettent au moteur d'écarter les sauts impossibles.
      expect(calledUrl().searchParams.get('timestamps')).toBe(
        '1757000000;1757000030',
      );
    });

    it('donne au moteur un point par seconde, et garde les indices de la demande', async () => {
      // OSRM ne compte qu'en secondes entières. À deux points par seconde, il
      // en perdait un quart et coupait la trace : 799 m au lieu de 1 650.
      fetchMock.mockResolvedValue(
        jsonResponse({
          ...MATCH_PAYLOAD,
          tracepoints: MATCH_PAYLOAD.tracepoints.map(
            (_, i) => MATCH_PAYLOAD.tracepoints[i && 2],
          ),
        }),
      );
      const start = 1757000000;

      const result = await provider.match({
        mode: 'driving',
        path: [0, 0.5, 1, 1.5, 2].map((after, i) => ({
          ...(i % 2 ? KALABAN : BAMAKO),
          timestamp: start + after,
          accuracyMeters: 10 + i,
        })),
      });

      expect(calledUrl().searchParams.get('timestamps')).toBe(
        [start, start + 1, start + 2].join(';'),
      );
      expect(calledUrl().searchParams.get('radiuses')).toBe('10;12;14');
      expect(calledUrl().pathname.split(';')).toHaveLength(3);
      expect(result.points.map((p) => p.sourceIndex)).toEqual([0, 2, 4]);
    });

    it('se passe de l’heure quand elle est la même partout', async () => {
      fetchMock.mockResolvedValue(jsonResponse(MATCH_PAYLOAD));

      await provider.match({
        mode: 'driving',
        path: [BAMAKO, KALABAN, BAMAKO].map((point) => ({
          ...point,
          timestamp: 1757000000,
        })),
      });

      expect(calledUrl().searchParams.get('timestamps')).toBeNull();
      expect(calledUrl().pathname.split(';')).toHaveLength(3);
    });

    it('n’invente pas d’horodatages quand la trace n’en a pas', async () => {
      fetchMock.mockResolvedValue(jsonResponse(MATCH_PAYLOAD));

      await provider.match({ mode: 'driving', path: [BAMAKO, KALABAN] });

      expect(calledUrl().searchParams.get('timestamps')).toBeNull();
    });

    it('borne le rayon de recherche autour de chaque point', async () => {
      fetchMock.mockResolvedValue(jsonResponse(MATCH_PAYLOAD));

      await provider.match({
        mode: 'driving',
        path: [
          { ...BAMAKO, accuracyMeters: 500 },
          { ...KALABAN, accuracyMeters: 1 },
        ],
      });

      // Une précision délirante annoncée par un téléphone ne doit pas faire
      // sauter le recalage à la rue d'à côté, ni le rendre impossible.
      expect(calledUrl().searchParams.get('radiuses')).toBe('50;5');
    });

    it('signale les points écartés par le moteur', async () => {
      fetchMock.mockResolvedValue(jsonResponse(MATCH_PAYLOAD));

      const result = await provider.match({
        mode: 'driving',
        path: [BAMAKO, KALABAN, BAMAKO],
      });

      // Trois points soumis, deux recalés : taire l'écart reviendrait à
      // laisser croire que toute la trace a été reconnue.
      expect(result.points).toHaveLength(2);
      expect(result.points.map((p) => p.sourceIndex)).toEqual([0, 2]);
      expect(result.confidence).toBe(0.82);
      expect(result.distanceMeters).toBe(201);
    });

    it('ne renvoie jamais un nom de rue vide', async () => {
      fetchMock.mockResolvedValue(jsonResponse(MATCH_PAYLOAD));

      const result = await provider.match({
        mode: 'driving',
        path: [BAMAKO, KALABAN, BAMAKO],
      });

      expect(result.points[0].streetName).toBe('Rue de Dakar');
      // Une chaîne vide s'afficherait comme un libellé manquant côté client.
      expect(result.points[1].streetName).toBeNull();
    });

    it('traite une trace irrécupérable comme une demande impossible, pas une panne', async () => {
      fetchMock.mockResolvedValue(jsonResponse({ code: 'NoMatch' }));

      // Changer de miroir n'y changerait rien : c'est la demande qui est en
      // cause, et le développeur doit le comprendre à son code d'erreur.
      await expect(
        provider.match({ mode: 'driving', path: [BAMAKO, KALABAN] }),
      ).rejects.toMatchObject({ code: PublicErrorCode.NO_ROUTE_FOUND });
    });

    it('lit le HTTP 400 d’OSRM comme une demande impossible, sans changer de miroir', async () => {
      // Le vrai OSRM répond `400 {code: "NoRoute" | "NoSegment"}` : pris pour
      // une panne, il valait « service indisponible » à un point hors réseau.
      process.env.OSRM_BASE_URL = 'https://osrm-1.test,https://osrm-2.test';
      provider = new OsrmRoutingProvider();
      fetchMock.mockResolvedValue(jsonResponse({ code: 'NoSegment' }, 400));

      await expect(
        provider.route({ mode: 'driving', waypoints: [BAMAKO, KALABAN] }),
      ).rejects.toMatchObject({ code: PublicErrorCode.NO_ROUTE_FOUND });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('bascule de miroir quand le premier répond mal', async () => {
      process.env.OSRM_BASE_URL = 'https://osrm-1.test,https://osrm-2.test';
      provider = new OsrmRoutingProvider();

      fetchMock
        .mockResolvedValueOnce(jsonResponse({}, 502))
        .mockResolvedValueOnce(jsonResponse(MATCH_PAYLOAD));

      const result = await provider.match({
        mode: 'driving',
        path: [BAMAKO, KALABAN],
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(calledUrl(0).host).toBe('osrm-1.test');
      expect(calledUrl(1).host).toBe('osrm-2.test');
      expect(result.points.length).toBeGreaterThan(0);
    });

    it('déclare le service indisponible quand tous les miroirs échouent', async () => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'));

      await expect(
        provider.match({ mode: 'driving', path: [BAMAKO, KALABAN] }),
      ).rejects.toBeInstanceOf(PublicApiError);
      await expect(
        provider.match({ mode: 'driving', path: [BAMAKO, KALABAN] }),
      ).rejects.toMatchObject({
        code: PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
      });
    });
  });
});

/**
 * Enrichissement des manœuvres : cap avant/après, carrefours, voies.
 *
 * Ces trois champs sont ADDITIFS au contrat existant — voir routing.types.ts.
 * Le test qui compte le plus est celui du cap à 0° : un `??` ou un `if (!v)`
 * naïf le confondrait avec « absent », alors que 0° est plein nord, une valeur
 * aussi valide que les 359 autres.
 */
describe('OsrmRoutingProvider — manœuvres enrichies', () => {
  const originalEnv = { ...process.env };
  let fetchMock: jest.Mock;
  let provider: OsrmRoutingProvider;

  beforeEach(() => {
    process.env.OSRM_BASE_URL = 'https://osrm.test';
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    provider = new OsrmRoutingProvider();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  function routeResponse(steps: unknown[]) {
    return jsonResponse({
      code: 'Ok',
      routes: [
        {
          distance: 500,
          duration: 60,
          geometry: {
            coordinates: [
              [-8.0028, 12.6392],
              [-8.0, 12.64],
            ],
          },
          legs: [{ distance: 500, duration: 60, steps }],
        },
      ],
    });
  }

  const STEPS = [
    {
      distance: 200,
      duration: 20,
      name: 'Rue du Départ',
      maneuver: {
        type: 'depart',
        location: [-8.0028, 12.6392],
        bearing_before: 0,
        bearing_after: 90,
      },
      intersections: [{ location: [-8.0028, 12.6392], bearings: [90] }],
    },
    {
      distance: 300,
      duration: 40,
      name: 'Rue du Virage',
      maneuver: {
        type: 'turn',
        modifier: 'right',
        location: [-8.001, 12.6395],
        bearing_before: 88,
        bearing_after: 5,
      },
      intersections: [
        {
          location: [-8.001, 12.6395],
          bearings: [5, 185, 270],
          lanes: [
            { indications: ['left'], valid: false },
            { indications: ['straight', 'right'], valid: true },
          ],
        },
      ],
    },
    {
      distance: 0,
      duration: 0,
      name: '',
      maneuver: { type: 'arrive', location: [-8.0, 12.64] },
    },
  ];

  it('reporte bearingBefore/bearingAfter, cap 0° compris', async () => {
    fetchMock.mockResolvedValue(routeResponse(STEPS));

    const result = await provider.route({
      waypoints: [BAMAKO, KALABAN],
      mode: 'driving',
    });

    const [depart, turn] = result.routes[0].legs[0].maneuvers;
    // 0° est le nord, une direction réelle — pas « absent ».
    expect(depart.bearingBefore).toBe(0);
    expect(depart.bearingAfter).toBe(90);
    expect(turn.bearingBefore).toBe(88);
    expect(turn.bearingAfter).toBe(5);
  });

  it('reporte les carrefours et leurs voies, avec leur validité', async () => {
    fetchMock.mockResolvedValue(routeResponse(STEPS));

    const result = await provider.route({
      waypoints: [BAMAKO, KALABAN],
      mode: 'driving',
    });

    const [, turn] = result.routes[0].legs[0].maneuvers;
    expect(turn.intersections).toHaveLength(1);
    expect(turn.intersections![0]).toEqual({
      location: { latitude: 12.6395, longitude: -8.001 },
      bearings: [5, 185, 270],
      lanes: [
        { indications: ['left'], valid: false },
        { indications: ['straight', 'right'], valid: true },
      ],
    });
  });

  it("n'invente jamais un tableau vide quand OSRM ne signale aucun carrefour", async () => {
    const stepsWithoutIntersections = STEPS.map((step) => {
      const { intersections, ...rest } = step;
      void intersections;
      return rest;
    });
    fetchMock.mockResolvedValue(routeResponse(stepsWithoutIntersections));

    const result = await provider.route({
      waypoints: [BAMAKO, KALABAN],
      mode: 'driving',
    });

    for (const maneuver of result.routes[0].legs[0].maneuvers) {
      expect(maneuver.intersections).toBeUndefined();
    }
  });

  it('écarte un cap hors plage plutôt que de le transmettre tel quel', async () => {
    const tampered = STEPS.map((step, i) =>
      i === 1
        ? {
            ...step,
            maneuver: {
              ...step.maneuver,
              bearing_before: 400,
              bearing_after: -1,
            },
          }
        : step,
    );
    fetchMock.mockResolvedValue(routeResponse(tampered));

    const result = await provider.route({
      waypoints: [BAMAKO, KALABAN],
      mode: 'driving',
    });

    const [, turn] = result.routes[0].legs[0].maneuvers;
    expect(turn.bearingBefore).toBeUndefined();
    expect(turn.bearingAfter).toBeUndefined();
  });

  it('ne laisse passer aucune voie sans indication exploitable', async () => {
    const tampered = STEPS.map((step, i) =>
      i === 1
        ? {
            ...step,
            intersections: [
              {
                location: [-8.001, 12.6395],
                bearings: [5, 185],
                lanes: [{ valid: true }], // pas d'`indications` : voie inexploitable
              },
            ],
          }
        : step,
    );
    fetchMock.mockResolvedValue(routeResponse(tampered));

    const result = await provider.route({
      waypoints: [BAMAKO, KALABAN],
      mode: 'driving',
    });

    const [, turn] = result.routes[0].legs[0].maneuvers;
    expect(turn.intersections![0].lanes).toBeUndefined();
  });

  it('forwards exclude query parameters when avoid features are requested', async () => {
    fetchMock.mockResolvedValue(routeResponse(STEPS));

    await provider.route({
      waypoints: [BAMAKO, KALABAN],
      mode: 'driving',
      avoid: ['tolls', 'unpaved'],
    });

    const url = new URL((fetchMock.mock.calls[0] as [string])[0]);
    expect(url.searchParams.get('exclude')).toBe('toll,unpaved');
  });

  it('blames the request, not the engine, when features cannot be avoided together', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          code: 'InvalidValue',
          message: 'Exclude flag combination is not supported.',
        },
        400,
      ),
    );

    await expect(
      provider.route({
        waypoints: [BAMAKO, KALABAN],
        mode: 'driving',
        avoid: ['ferries', 'unpaved'],
      }),
    ).rejects.toMatchObject({
      code: PublicErrorCode.INVALID_PARAMETER,
      status: 400,
    });
  });

  it('fails cleanly when walking is requested without OSRM_FOOT_URL (no car fallback)', async () => {
    delete process.env.OSRM_FOOT_URL;
    await expect(
      provider.route({
        waypoints: [BAMAKO, KALABAN],
        mode: 'walking',
      }),
    ).rejects.toMatchObject({
      code: PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('optimizes waypoint order via /trip and snaps coordinates via /nearest', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        trips: [
          {
            distance: 2400,
            duration: 320,
            geometry: {
              coordinates: [
                [-8.0028, 12.6392],
                [-7.99, 12.645],
                [-7.9592, 12.5906],
              ],
            },
            legs: [],
          },
        ],
        waypoints: [
          { waypoint_index: 0, location: [-8.0028, 12.6392], name: 'Start' },
          { waypoint_index: 2, location: [-7.9592, 12.5906], name: 'Last' },
          { waypoint_index: 1, location: [-7.99, 12.645], name: 'Middle' },
        ],
      }),
    );

    const opt = await provider.optimize({
      waypoints: [BAMAKO, KALABAN, { latitude: 12.645, longitude: -7.99 }],
      mode: 'motorcycle',
      roundtrip: false,
      source: 'first',
    });
    expect(opt.waypointOrder).toEqual([0, 2, 1]);
    expect(opt.route.distanceMeters).toBe(2400);
    expect(opt.route.durationSeconds).toBe(320);

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        waypoints: [
          {
            location: [-8.0027, 12.6391],
            distance: 14.3,
            name: 'Avenue Modibo Keïta',
          },
        ],
      }),
    );
    const snap = await provider.nearest({
      point: BAMAKO,
      mode: 'driving',
      number: 1,
    });
    expect(snap.points[0]).toEqual({
      location: { latitude: 12.6391, longitude: -8.0027 },
      distanceMeters: 14.3,
      name: 'Avenue Modibo Keïta',
    });
  });

  describe('optimize avec un ordre imposé', () => {
    const DELIVERY = { latitude: 12.6393, longitude: -8.0029 };
    const waypoints = [BAMAKO, KALABAN, DELIVERY];
    const calledUrl = (index = 0) =>
      new URL((fetchMock.mock.calls as Array<[string]>)[index][0]);
    const LINE = [
      [-8.0028, 12.6392],
      [-7.9592, 12.5906],
      [-8.0029, 12.6393],
    ];
    const answers = (points: number, coordinates = LINE) => {
      // La livraison est à la porte du livreur, le retrait est loin.
      fetchMock.mockResolvedValueOnce(
        jsonResponse({
          code: 'Ok',
          durations: [
            [0, 600, 15],
            [600, 0, 600],
            [15, 600, 0],
          ],
          distances: [
            [0, 6000, 30],
            [6000, 0, 6000],
            [30, 6000, 0],
          ],
        }),
      );
      fetchMock.mockResolvedValueOnce(
        jsonResponse({
          code: 'Ok',
          routes: [
            {
              distance: 12000,
              duration: 1200,
              geometry: { coordinates },
              legs: Array.from({ length: points - 1 }, () => ({ steps: [] })),
            },
          ],
          waypoints: Array.from({ length: points }, (_, i) => ({
            location: [-8 - i / 100, 12],
            name: i === 1 ? ' Rue 12 ' : '',
          })),
        }),
      );
    };

    it('demande les durées, puis la route dans l’ordre permis', async () => {
      answers(3);

      const result = await provider.optimize({
        waypoints,
        mode: 'motorcycle',
        roundtrip: false,
        source: 'first',
        before: [[1, 2]],
      });

      expect(calledUrl(0).pathname).toContain('/table/v1/');
      expect(calledUrl(1).pathname).toMatch(
        /\/route\/v1\/.*-8\.0028,12\.6392;-7\.9592,12\.5906;-8\.0029,12\.6393$/,
      );
      // Sans demi-tour aux arrêts, la route serait plus longue que les durées
      // qui ont servi à choisir l'ordre.
      expect(calledUrl(1).searchParams.get('continue_straight')).toBe('false');
      expect(result.waypointOrder).toEqual([0, 1, 2]);
      expect(result.waypoints[1]).toEqual({
        inputIndex: 1,
        tripIndex: 1,
        location: { latitude: 12, longitude: -8.01 },
        name: 'Rue 12',
      });
      expect(result.waypoints[2].name).toBeNull();
      expect(result.route.legs).toHaveLength(2);
    });

    it('revient au départ quand la tournée est une boucle', async () => {
      answers(4);

      const result = await provider.optimize({
        waypoints,
        mode: 'driving',
        before: [[1, 2]],
      });

      const points = calledUrl(1).pathname.split('/').pop()!.split(';');
      expect(points).toHaveLength(4);
      expect(points[3]).toBe(points[0]);
      // Le retour n'est pas un arrêt de plus.
      expect(result.waypoints).toHaveLength(3);
      expect(result.route.legs).toHaveLength(3);
    });

    it('trace le retour même quand le dernier arrêt est près du départ', async () => {
      // Le nettoyage du tracé coupe ce qui dépasse l'arrivée : ici, le départ.
      const start = [-8.0028, 12.6392];
      answers(4, [...LINE, [-8.0045, 12.6394], start]);

      const { route } = await provider.optimize({
        waypoints,
        mode: 'driving',
        before: [[1, 2]],
      });

      expect(route.geometry.coordinates.at(-1)).toEqual(start);
    });

    it('laisse `trip` répondre quand rien n’est imposé', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse({ code: 'Ok', trips: [{ legs: [] }], waypoints: [] }),
      );

      await provider.optimize({ waypoints, mode: 'driving', before: [] });

      expect(calledUrl().pathname).toContain('/trip/v1/');
    });
  });
});
