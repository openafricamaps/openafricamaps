import {
  createMapLibreOptions,
  GoogleMapsAdapter,
  MapboxAdapter,
  OamApiError,
  OamClient,
} from '../../packages/sdk/src';

describe('@openafricamaps/sdk', () => {
  it('calls geocoding endpoints with Bearer auth and retries transient 503', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers(),
        json: () =>
          Promise.resolve({ error: { code: 'BUSY', message: 'wait' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: () =>
          Promise.resolve({
            data: [
              {
                name: 'Badalabougou',
                location: { latitude: 12.6392, longitude: -8.0028 },
                source: 'local',
                plusCode: { global: '7C4HJXQ9+22' },
              },
            ],
          }),
      });

    const client = new OamClient({
      baseUrl: 'https://maps.example.org',
      apiKey: 'oam_test_key',
      maxRetries: 2,
      fetch: fetchMock,
    });

    const res = await client.geocode({ q: 'Badalabougou', country: 'ml' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.data[0].plusCode?.global).toBe('7C4HJXQ9+22');
    expect(client.styleUrl('dark', { lang: 'fr' })).toBe(
      'https://maps.example.org/v1/maps/styles/dark?lang=fr&key=oam_test_key',
    );
    expect(
      client.staticMapUrl({
        center: [12.6392, -8.0028],
        zoom: 13,
        markers: ['12.6392,-8.0028,#E63946,A'],
      }),
    ).toContain('/v1/maps/static?');
  });

  it('sends the language under the name the API reads, and aggregates places', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: () => Promise.resolve({ data: { total: 0, categories: [] } }),
    });
    const client = new OamClient({
      baseUrl: 'https://maps.example.org',
      fetch: fetchMock,
    });

    await client.navigation({
      from: '12.6,-8',
      to: '12.7,-8',
      lang: 'en',
      destinationName: 'Point G',
    });
    await client.reverse([12.6, -8], { lang: 'en' });
    await client.aggregatePlaces({ center: [12.6, -8], radiusMeters: 500 });

    const calls = fetchMock.mock.calls as Array<[string, { body?: string }]>;
    expect(calls[0][0]).toContain('language=en');
    expect(calls[0][0]).toContain('destination_name=Point+G');
    expect(calls[1][0]).toContain('language=en');
    await client.reverse([12.6, -8], { includeBuilding: true });
    await client.buildings({ bbox: [-8.01, 12.6, -8, 12.61], limit: 50 });
    expect(calls[3][0]).toContain('includeBuilding=true');
    expect(decodeURIComponent(calls[4][0])).toBe(
      'https://maps.example.org/v1/buildings?bbox=-8.01,12.6,-8,12.61&limit=50',
    );
    expect(client.offlinePackSearchUrl('bamako')).toBe(
      'https://maps.example.org/v1/offline/packs/bamako/search',
    );
    expect(calls[2][0]).toBe('https://maps.example.org/v1/places/aggregate');
    expect(JSON.parse(calls[2][1].body!)).toEqual({
      center: { latitude: 12.6, longitude: -8 },
      radiusMeters: 500,
    });
  });

  it('throws typed OamApiError on non-retriable HTTP errors', async () => {
    const client = new OamClient({
      baseUrl: 'https://maps.example.org/v1',
      maxRetries: 0,
      fetch: jest.fn().mockResolvedValue({
        ok: false,
        status: 400,
        headers: new Headers(),
        json: () =>
          Promise.resolve({
            error: {
              code: 'INVALID_COORDINATES',
              message: 'Bad lat,lng',
              field: 'at',
              requestId: 'req-9',
            },
          }),
      }),
    });

    await expect(client.reverse('bad')).rejects.toBeInstanceOf(OamApiError);
  });

  it('builds MapLibre transformRequest options and adapts Google Maps & Mapbox contracts', async () => {
    const fetchMock = jest.fn((url: string) => {
      if (url.includes('/geocode?')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: [
                {
                  name: 'Bamako',
                  location: { latitude: 12.6392, longitude: -8.0028 },
                  source: 'local',
                  plusCode: { global: '7C4HJXQ9+22', local: 'JXQ9+22' },
                },
              ],
            }),
        });
      }
      if (url.includes('/navigation?')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: {
                engine: 'osrm',
                routes: [
                  {
                    distanceMeters: 2500,
                    durationSeconds: 300,
                    geometry: {
                      type: 'LineString',
                      coordinates: [
                        [-8.0028, 12.6392],
                        [-7.99, 12.65],
                      ],
                    },
                    legs: [
                      {
                        distanceMeters: 2500,
                        durationSeconds: 300,
                        maneuvers: [
                          {
                            type: 'depart',
                            streetName: 'Rue 14',
                            distanceMeters: 2500,
                            durationSeconds: 300,
                            location: {
                              latitude: 12.6392,
                              longitude: -8.0028,
                            },
                            instruction: 'Head north on Rue 14',
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            }),
        });
      }
      if (url.includes('/geocode/reverse?')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: {
                country: { code: 'ML', name: 'Mali' },
                breadcrumb: [{ name: 'Bamako', level: 1 }],
                locality: { name: 'Bolibana', kind: 'QUARTER' },
                landmark: { name: 'BNDA', distanceMeters: 10 },
                plusCode: { global: '7C4HJXQW+PV', local: '+PV' },
                resolution: 'VORONOI',
              },
            }),
        });
      }
      if (url.includes('/places/along-route')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: [
                {
                  id: 'n1',
                  name: 'Pharmacie Centrale',
                  location: { latitude: 12.64, longitude: -8.0 },
                },
              ],
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            data: {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: {
                    minutes: 10,
                    mode: 'driving',
                    reachable: true,
                  },
                  geometry: {
                    type: 'Polygon',
                    coordinates: [
                      [
                        [-8.01, 12.63],
                        [-7.99, 12.63],
                        [-8.0, 12.65],
                        [-8.01, 12.63],
                      ],
                    ],
                  },
                },
              ],
            },
          }),
      });
    });

    const client = new OamClient({
      baseUrl: 'https://maps.example.org/v1',
      apiKey: 'pk_123',
      fetch: fetchMock as unknown as typeof fetch,
    });

    const ml = createMapLibreOptions(client, { style: 'light', lang: 'en' });
    expect(ml.style).toContain('/maps/styles/light?lang=en');
    expect(ml.style).not.toContain('key=');
    expect(ml.attributionControl).toBe(false);
    expect(client.legalUrl()).toBe('https://maps.example.org/legal');
    expect(
      ml.transformRequest(
        'https://maps.example.org/v1/tiles/basemap/0/0/0.pbf',
      ),
    ).toEqual({
      url: 'https://maps.example.org/v1/tiles/basemap/0/0/0.pbf',
      headers: { Authorization: 'Bearer pk_123' },
    });
    // Prefix-lookalike origin must NEVER receive the Bearer API key.
    expect(
      ml.transformRequest(
        'https://maps.example.org.attacker.tld/v1/tiles/0/0/0.pbf',
      ),
    ).toEqual({
      url: 'https://maps.example.org.attacker.tld/v1/tiles/0/0/0.pbf',
    });

    const gmaps = new GoogleMapsAdapter(client);
    const gGeo = await gmaps.geocode({ address: 'Bamako', region: 'ml' });
    expect(gGeo.status).toBe('OK');
    expect(gGeo.results[0].geometry.location).toEqual({
      lat: 12.6392,
      lng: -8.0028,
    });
    const gDir = await gmaps.directions({
      origin: { lat: 12.6392, lng: -8.0028 },
      destination: { lat: 12.65, lng: -7.99 },
      mode: 'motorcycle',
    });
    expect(gDir.routes[0].legs[0].distance.value).toBe(2500);

    const gRev = await gmaps.reverseGeocode({
      latlng: { lat: 12.6392, lng: -8.0028 },
    });
    expect(gRev.status).toBe('OK');
    expect(gRev.results[0].formatted_address).toContain('Bolibana');
    expect(gRev.results[0].geometry.location).toEqual({
      lat: 12.6392,
      lng: -8.0028,
    });

    const mb = new MapboxAdapter(client);
    const mbGeo = await mb.forwardGeocode({ query: 'Bamako' });
    expect(mbGeo.features[0].center).toEqual([-8.0028, 12.6392]);
    const mbRev = await mb.reverseGeocode([-8.0028, 12.6392]);
    expect(mbRev.features[0].center).toEqual([-8.0028, 12.6392]);
    expect(mbRev.features[0].place_name).toContain('Bolibana');
    const mbIso = await mb.getIsochrone({
      coordinates: [-8.0028, 12.6392],
      contoursMinutes: [10],
    });
    expect(mbIso.features).toHaveLength(1);
    expect(mbIso.features[0].properties.contour).toBe(10);

    const corridor = await client.placesAlongRoute({
      coordinates: [
        [-8.0279, 12.6335],
        [-7.9912, 12.6462],
      ],
      bufferMeters: 300,
    });
    expect(corridor.data).toHaveLength(1);
    const alongCall = fetchMock.mock.calls.find(([u]) =>
      String(u).includes('/places/along-route'),
    ) as [string, { body?: string }] | undefined;
    expect(JSON.parse(alongCall?.[1]?.body ?? '{}')).toMatchObject({
      route: {
        type: 'LineString',
        coordinates: [
          [-8.0279, 12.6335],
          [-7.9912, 12.6462],
        ],
      },
      bufferMeters: 300,
    });
  });

  it('supports PNG/WebP static maps and capabilities discovery', async () => {
    const fetchMock = jest.fn((url: string) =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: url }),
      }),
    );
    const client = new OamClient({
      baseUrl: 'https://maps.example.org',
      apiKey: 'oam_live_v2',
      fetch: fetchMock as unknown as typeof fetch,
    });

    const pngUrl = client.staticMapUrl({
      center: [12.6392, -8.0028],
      format: 'png',
      scale: 2,
      quality: 90,
    });
    expect(pngUrl).toContain('format=png');
    expect(pngUrl).toContain('scale=2');
    expect(pngUrl).toContain('quality=90');

    await client.capabilities();
    expect(fetchMock.mock.calls[0][0]).toContain('/v1/capabilities');
  });
});
