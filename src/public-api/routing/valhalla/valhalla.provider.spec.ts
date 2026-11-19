import { PublicErrorCode } from '../../public-api.errors';
import { encodeValhallaPolyline } from './valhalla-polyline';
import { ValhallaRoutingProvider } from './valhalla.provider';

describe('ValhallaRoutingProvider', () => {
  const savedEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...savedEnv };
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('reports supports=true only when VALHALLA_BASE_URL is configured', () => {
    const provider = new ValhallaRoutingProvider();
    delete process.env.VALHALLA_BASE_URL;
    expect(provider.supports('driving')).toBe(false);

    process.env.VALHALLA_BASE_URL = 'http://valhalla:8002/';
    expect(provider.supports('driving')).toBe(true);
    expect(provider.supports('walking')).toBe(true);
    expect(provider.supports('cycling')).toBe(true);
  });

  it('maps /route response including 6-digit polyline and avoid options', async () => {
    process.env.VALHALLA_BASE_URL = 'http://valhalla:8002';
    const shape = encodeValhallaPolyline([
      [-8.0028, 12.6392],
      [-7.99, 12.65],
    ]);
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          trip: {
            summary: { length: 2.4, time: 300 },
            legs: [
              {
                summary: { length: 2.4, time: 300 },
                shape,
                maneuvers: [
                  {
                    type: 1,
                    length: 2.4,
                    time: 300,
                    begin_shape_index: 0,
                    street_names: ['Avenue de la Nation'],
                  },
                ],
              },
            ],
          },
        }),
    });
    globalThis.fetch = fetchMock;

    const provider = new ValhallaRoutingProvider();
    const res = await provider.route({
      waypoints: [
        { latitude: 12.6392, longitude: -8.0028 },
        { latitude: 12.65, longitude: -7.99 },
      ],
      mode: 'motorcycle',
      avoid: ['tolls', 'unpaved'],
    });

    expect(res.engine).toBe('valhalla');
    expect(res.routes[0].distanceMeters).toBe(2400);
    expect(res.routes[0].geometry.coordinates[0][0]).toBeCloseTo(-8.0028, 4);
    expect(res.routes[0].legs[0].maneuvers[0]).toMatchObject({
      type: 'depart',
      streetName: 'Avenue de la Nation',
    });

    const firstCall = fetchMock.mock.calls[0] as [string, { body: string }];
    const body = JSON.parse(firstCall[1].body) as {
      costing: string;
      costing_options: { motorcycle: Record<string, number> };
    };
    expect(body.costing).toBe('motorcycle');
    expect(body.costing_options.motorcycle).toEqual({
      use_tolls: 0,
      exclude_unpaved: 1,
    });
  });

  it('supports matrix, match, native isochrone, optimize, and nearest', async () => {
    process.env.VALHALLA_BASE_URL = 'http://valhalla:8002';
    const shape = encodeValhallaPolyline([
      [-8.0, 12.6],
      [-7.99, 12.61],
    ]);
    const fetchMock = jest.fn((url: string) => {
      if (url.endsWith('/sources_to_targets')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              sources_to_targets: [[{ time: 120, distance: 1.5 }]],
            }),
        });
      }
      if (url.endsWith('/trace_route')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              confidence_score: 0.91,
              trip: {
                summary: { length: 1.5, time: 120 },
                legs: [{ summary: { length: 1.5, time: 120 }, shape }],
              },
            }),
        });
      }
      if (url.endsWith('/isochrone')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              features: [
                {
                  properties: { contour: 10 },
                  geometry: {
                    type: 'Polygon',
                    coordinates: [
                      [
                        [-8.01, 12.6],
                        [-7.99, 12.6],
                        [-8.0, 12.62],
                        [-8.01, 12.6],
                      ],
                    ],
                  },
                },
              ],
            }),
        });
      }
      if (url.endsWith('/optimized_route')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              trip: {
                summary: { length: 3.1, time: 240 },
                legs: [{ summary: { length: 3.1, time: 240 }, shape }],
                locations: [
                  { lat: 12.6, lon: -8.0, original_index: 0, street: 'Start' },
                  { lat: 12.61, lon: -7.99, original_index: 1, street: 'Stop' },
                ],
              },
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              edges: [
                {
                  correlated_lat: 12.6392,
                  correlated_lon: -8.0028,
                  distance: 4.2,
                  edge_info: { names: ['Rue 14'] },
                },
              ],
            },
          ]),
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = new ValhallaRoutingProvider();

    const matrix = await provider.matrix({
      origins: [{ latitude: 12.6, longitude: -8.0 }],
      destinations: [{ latitude: 12.61, longitude: -7.99 }],
      mode: 'driving',
    });
    expect(matrix).toEqual({
      durations: [[120]],
      distances: [[1500]],
      engine: 'valhalla',
    });

    const match = await provider.match({
      path: [
        { latitude: 12.6, longitude: -8.0 },
        { latitude: 12.61, longitude: -7.99 },
      ],
      mode: 'driving',
    });
    expect(match.confidence).toBe(0.91);
    expect(match.distanceMeters).toBe(1500);

    const iso = await provider.isochrone({
      center: { latitude: 12.6, longitude: -8.0 },
      contourMinutes: [10],
      mode: 'walking',
    });
    expect(iso.contours[0].reachable).toBe(true);
    expect(iso.engine).toBe('valhalla');

    const opt = await provider.optimize({
      waypoints: [
        { latitude: 12.6, longitude: -8.0 },
        { latitude: 12.61, longitude: -7.99 },
      ],
      mode: 'cycling',
      roundtrip: false,
    });
    expect(opt.waypointOrder).toEqual([0, 1]);

    const nearest = await provider.nearest({
      point: { latitude: 12.6392, longitude: -8.0028 },
      mode: 'driving',
    });
    expect(nearest.points[0].name).toBe('Rue 14');
  });

  it('throws NO_ROUTE_FOUND on Valhalla 400 and ROUTING_ENGINE_UNAVAILABLE on 503', async () => {
    process.env.VALHALLA_BASE_URL = 'http://valhalla:8002';
    const provider = new ValhallaRoutingProvider();

    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: () =>
        Promise.resolve({ error_code: 442, error: 'No path could be found' }),
    });

    await expect(
      provider.route({
        waypoints: [
          { latitude: 0, longitude: 0 },
          { latitude: 1, longitude: 1 },
        ],
        mode: 'driving',
      }),
    ).rejects.toMatchObject({ code: PublicErrorCode.NO_ROUTE_FOUND });

    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: () => Promise.resolve({ error: 'Busy' }),
    });

    await expect(
      provider.nearest({
        point: { latitude: 12.6, longitude: -8.0 },
        mode: 'driving',
      }),
    ).rejects.toMatchObject({
      code: PublicErrorCode.ROUTING_ENGINE_UNAVAILABLE,
    });
  });
});
