import {
  createAddressAutocomplete,
  createMapLibreOptions,
  GoogleMapsAdapter,
  MapboxAdapter,
  OamApiError,
  OamClient,
} from '../../sdks/sdk/src';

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
                source: 'local',
                type: 'locality',
                id: '8261cdab-6fca-449b-b4f7-dfb72ac6cf0d',
                name: 'Badalabougou',
                countryCode: 'ML',
                location: { latitude: 12.6392, longitude: -8.0028 },
                confidence: 1,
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
    expect(res.data[0].type).toBe('locality');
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
    expect(client.offlinePackSearchUrl('bamako')).toBe(
      'https://maps.example.org/v1/maps/offline/packs/bamako/search',
    );
    expect(calls[2][0]).toBe('https://maps.example.org/v1/places/aggregate');
    expect(JSON.parse(calls[2][1].body!)).toEqual({
      center: { latitude: 12.6, longitude: -8 },
      radiusMeters: 500,
    });
  });

  it('calls fetch as a browser wants it: never as a method of the client', async () => {
    // A browser answers "Illegal invocation" otherwise; Node.js does not check.
    const browserFetch = jest.fn(function (this: unknown) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError('Illegal invocation');
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data: { status: 'ok' } }),
      });
    }) as unknown as typeof fetch;
    const own = globalThis.fetch;
    globalThis.fetch = browserFetch;
    try {
      const baseUrl = 'https://maps.example.org';
      for (const options of [{ baseUrl }, { baseUrl, fetch: browserFetch }]) {
        const { data } = await new OamClient(options).health();
        expect(data.status).toBe('ok');
      }
    } finally {
      globalThis.fetch = own;
    }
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
                  source: 'local',
                  type: 'admin_area',
                  id: 'aba8d122-8048-41fd-9d7b-fd212100a0ae',
                  name: 'Bamako',
                  countryCode: 'ML',
                  location: { latitude: 12.6392, longitude: -8.0028 },
                  confidence: 1,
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
              meta: {},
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
                humanAddress: 'À côté de BNDA, Bolibana, Bamako',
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
        'https://maps.example.org/v1/maps/tiles/basemap/0/0/0.pbf',
      ),
    ).toEqual({
      url: 'https://maps.example.org/v1/maps/tiles/basemap/0/0/0.pbf',
      headers: { Authorization: 'Bearer pk_123' },
    });
    // Prefix-lookalike origin must NEVER receive the Bearer API key.
    expect(
      ml.transformRequest(
        'https://maps.example.org.attacker.tld/v1/maps/tiles/0/0/0.pbf',
      ),
    ).toEqual({
      url: 'https://maps.example.org.attacker.tld/v1/maps/tiles/0/0/0.pbf',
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

  /** A client answering `data`, and the requests it made. */
  function answering(data: unknown, meta: object = {}) {
    const fetchMock = jest.fn((_url: string, _init: { body?: string }) =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ data, meta, attribution: [] }),
      }),
    );
    const client = new OamClient({
      baseUrl: 'https://maps.example.org',
      fetch: fetchMock as unknown as typeof fetch,
    });
    const sent = (index = 0) => new URL(fetchMock.mock.calls[index][0]);
    return { client, sent };
  }

  // Trimmed from real answers of the API (Mali data).
  const RUE_14 = {
    source: 'osm',
    type: 'residential',
    id: 'street:rue 14',
    name: 'Rue 14',
    displayName: "Rue 14, Kayes N'Di Ouest, Kayes",
    countryCode: 'ml',
    location: { latitude: 14.457658, longitude: -11.438913 },
    confidence: null,
    matchedSubstrings: [{ offset: 0, length: 6 }],
  };
  const PLUS_CODE = {
    source: 'local',
    type: 'plus_code',
    id: 'olc:7C4HJXQW+MV',
    name: '7C4HJXQW+MV',
    displayName: '7C4HJXQW+MV, Bolibana, Mali',
    countryCode: 'ml',
    location: { latitude: 12.6391875, longitude: -8.0028125 },
    confidence: 1,
  };
  const WITHOUT_CENTRE = { ...RUE_14, id: 'a1', location: null };

  it('sends the position of a search as `near`, the name the API reads', async () => {
    const { client, sent } = answering({ places: [], addresses: [] });
    await client.search({ q: 'pharmacie', at: [12.6392, -8.0028] });
    await client.search({
      q: 'pharmacie',
      near: [12.6392, -8.0028],
      radiusMeters: 2000,
      worldwide: true,
    });

    expect(sent(0).searchParams.get('near')).toBe('12.6392,-8.0028');
    expect(sent(0).searchParams.has('at')).toBe(false);
    expect(sent(1).search).toBe(
      '?q=pharmacie&near=12.6392%2C-8.0028&radius=2000&worldwide=true',
    );
  });

  it('sends the area, locality and geometry filters', async () => {
    const { client, sent } = answering([]);
    await client.places({ area: 'a1', bbox: [-8.1, 12.55, -7.9, 12.7] });
    await client.areas('ml', { level: 2, parent: 'a1', q: 'kati' });
    await client.area('bamako adm2');
    await client.localities({ area: 'a1', geometry: true });
    await client.locality('l 1', { geometry: true });
    await client.locality('l1');

    expect(sent(0).search).toBe('?area=a1&bbox=-8.1%2C12.55%2C-7.9%2C12.7');
    expect(sent(1).search).toBe('?level=2&parent=a1&q=kati');
    expect(sent(2).pathname).toBe('/v1/regions/areas/bamako%20adm2');
    expect(sent(3).search).toBe('?area=a1&geometry=true');
    expect(sent(4).pathname).toBe('/v1/regions/localities/l%201');
    expect(sent(4).search).toBe('?geometry=true');
    expect(sent(5).search).toBe('');
  });

  it('sends the stops that must come before others', async () => {
    const bodies: unknown[] = [];
    const client = new OamClient({
      baseUrl: 'https://maps.example.org',
      fetch: (_url: string, init: { body: string }) => {
        bodies.push(JSON.parse(init.body));
        return Promise.resolve(Response.json({ data: {} }));
      },
    });
    const waypoints = [
      [12.664, -7.984],
      [12.6231, -7.9966],
    ] as const;

    await client.optimize({ waypoints: [...waypoints], before: [[0, 1]] });
    await client.optimize({ waypoints: [...waypoints] });

    expect(bodies[0]).toMatchObject({ before: [[0, 1]] });
    expect(bodies[1]).not.toHaveProperty('before');
  });

  it('keeps the documentation link of an error', async () => {
    const docs = 'https://example.org/errors.md#invalid_parameter';
    const client = new OamClient({
      baseUrl: 'https://maps.example.org',
      fetch: jest.fn().mockResolvedValue({
        ok: false,
        status: 400,
        headers: new Headers(),
        json: () =>
          Promise.resolve({ error: { code: 'INVALID_PARAMETER', docs } }),
      }),
    });
    await expect(client.countries()).rejects.toMatchObject({ docs });
  });

  it('adapts results with a full label, a Plus Code or no position', async () => {
    const { client } = answering([RUE_14, PLUS_CODE, WITHOUT_CENTRE]);

    const google = await new GoogleMapsAdapter(client).geocode({
      address: 'rue 14',
    });
    expect(google.results.map((r) => r.formatted_address)).toEqual([
      RUE_14.displayName,
      PLUS_CODE.displayName,
    ]);
    expect(google.results.map((r) => r.plus_code)).toEqual([
      undefined,
      { global_code: '7C4HJXQW+MV' },
    ]);

    const mapbox = await new MapboxAdapter(client).forwardGeocode({
      query: 'rue 14',
    });
    expect(mapbox.features.map((f) => f.place_name)).toEqual([
      RUE_14.displayName,
      PLUS_CODE.displayName,
    ]);
    expect(mapbox.features[0].text).toBe('Rue 14');
    expect(mapbox.features[1].properties.plus_code).toBe('7C4HJXQW+MV');
  });

  it('asks for the language of the adapters without its region', async () => {
    const reverse = answering({
      humanAddress: 'Next to BNDA, Bolibana, Bamako',
      plusCode: { global: '7C4HJXQW+MV', local: '+MV' },
    });
    const google = await new GoogleMapsAdapter(reverse.client).reverseGeocode({
      latlng: { lat: 12.6392, lng: -8.0028 },
      language: 'en-US',
    });
    expect(reverse.sent().searchParams.get('language')).toBe('en');
    expect(google.results[0]).toMatchObject({
      formatted_address: 'Next to BNDA, Bolibana, Bamako',
      plus_code: { global_code: '7C4HJXQW+MV' },
    });

    const routes = answering({ engine: 'osrm', routes: [] });
    const mapbox = new MapboxAdapter(routes.client);
    const waypoints = [
      [-8.0028, 12.6392],
      [-7.98, 12.65],
    ] as Array<[number, number]>;
    await mapbox.getDirections({ waypoints, language: 'pt-BR' });
    await mapbox.getDirections({ waypoints });
    expect(routes.sent(0).pathname).toBe('/v1/routes/navigation');
    expect(routes.sent(0).searchParams.get('language')).toBe('pt');
    expect(routes.sent(1).pathname).toBe('/v1/routes/directions');
  });

  it('answers the other Google calls in their shape', async () => {
    const place = {
      id: 'n1',
      name: 'Pharmacie du Fleuve',
      location: { latitude: 12.6, longitude: -8 },
      address: null,
      category: { slug: 'pharmacie' },
      contact: { phone: '+223 20', website: null },
      isOpenNow: true,
      geo: { locality: { name: 'Lafiabougou' } },
    };
    const nearby = await new GoogleMapsAdapter(
      answering([place]).client,
    ).nearbySearch({ location: { lat: 12.6, lng: -8 }, type: 'pharmacie' });
    expect(nearby.results[0]).toEqual({
      place_id: 'n1',
      name: 'Pharmacie du Fleuve',
      vicinity: 'Lafiabougou',
      types: ['pharmacie'],
      geometry: { location: { lat: 12.6, lng: -8 } },
      opening_hours: { open_now: true },
    });

    const suggested = await new GoogleMapsAdapter(
      answering([RUE_14]).client,
    ).placeAutocomplete({ input: 'rue 14' });
    expect(suggested.predictions[0].structured_formatting.main_text).toBe(
      'Rue 14',
    );
    expect(
      suggested.predictions[0].structured_formatting.secondary_text,
    ).not.toMatch(/^,|Rue 14/);

    const checked = await new GoogleMapsAdapter(
      answering({
        verdict: 'TO_CONFIRM',
        parts: [{ status: 'CORRECTED' }, { status: 'CONFIRMED' }],
        suggestedAddress: 'Badalabougou, Bamako',
        location: null,
      }).client,
    ).validateAddress({ address: { addressLines: ['badalabugu', 'Bamako'] } });
    expect(checked.result.verdict).toEqual({
      addressComplete: false,
      hasUnconfirmedComponents: false,
      hasReplacedComponents: true,
    });
  });

  it('answers the matrix of Mapbox for the points picked', async () => {
    const { client, sent } = answering({ durations: [[60]], distances: [[1]] });
    const matrix = await new MapboxAdapter(client).getMatrix({
      coordinates: [
        [-8, 12],
        [-7, 13],
      ],
      sources: [1],
      destinations: [0],
    });
    expect(matrix).toEqual({
      code: 'Ok',
      durations: [[60]],
      distances: [[1]],
    });
    expect(sent().searchParams.get('origins')).toBe('13,-7');
    expect(sent().searchParams.get('destinations')).toBe('12,-8');
  });

  it('warns Google callers when a car route replaces the requested mode', async () => {
    const { client } = answering(
      {
        engine: 'osrm',
        routes: [{ legs: [], geometry: { type: 'LineString' } }],
      },
      { modeFallback: { message: 'computed for a car' } },
    );
    const res = await new GoogleMapsAdapter(client).directions({
      origin: '12.6392,-8.0028',
      destination: '12.65,-7.98',
      mode: 'motorcycle',
    });
    expect(res.routes[0].warnings).toEqual(['computed for a car']);
  });

  it('lists suggestions with their full label, without those that have no position', async () => {
    interface FakeElement {
      children: FakeElement[];
      textContent: string;
      click?: () => void;
    }
    const element = (): FakeElement & Record<string, unknown> => {
      const el: FakeElement & Record<string, unknown> = {
        children: [],
        textContent: '',
        style: {},
        setAttribute: () => undefined,
        appendChild: (child: FakeElement) => el.children.push(child),
        addEventListener: (_: string, listener: () => void) =>
          (el.click = listener),
      };
      return el;
    };
    const list = element();
    const created = [list];
    const host = globalThis as { document?: unknown };
    host.document = {
      createElement: () => created.shift() ?? element(),
    };
    try {
      const { client, sent } = answering([WITHOUT_CENTRE, RUE_14]);
      let type = () => undefined as void;
      const input = {
        value: 'rue 14',
        addEventListener: (_: string, listener: () => void) =>
          (type = listener),
      };
      const onSelect = jest.fn();
      createAddressAutocomplete(input as never, client, {
        debounceMs: 0,
        worldwide: true,
        onSelect,
      });
      type();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(sent().searchParams.get('worldwide')).toBe('true');
      expect(list.children.map((li) => li.textContent)).toEqual([
        RUE_14.displayName,
      ]);
      list.children[0].click?.();
      expect(input.value).toBe(RUE_14.displayName);
      expect(onSelect).toHaveBeenCalledWith({
        name: 'Rue 14',
        ...RUE_14.location,
      });
    } finally {
      delete host.document;
    }
  });
});
