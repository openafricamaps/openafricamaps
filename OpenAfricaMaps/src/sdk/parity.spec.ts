import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DECORATORS } from '@nestjs/swagger';
import { OamClient } from '../../sdks/sdk/src';
import { PUBLIC_API_CONTROLLERS } from '../public-api/public-api.controllers';

/** Every route of the API has an SDK method, every query parameter an option. */

interface ServerRoute {
  name: string;
  matches: (method: string, path: string) => boolean;
  query: string[];
}

const SERVED_OTHERWISE = [
  'GET /', // list of routes, for people
  'GET /maps/tiles/basemap/:z/:x/:y', // addresses given by `mapMetadata()`
  'GET /maps/tiles/admin/:z/:x/:y',
  'GET /routes/map-matching', // short forms of the POST routes
  'GET /routes/optimize',
];

function serverRoutes(): ServerRoute[] {
  return PUBLIC_API_CONTROLLERS.flatMap((controller) => {
    const prefix = Reflect.getMetadata(PATH_METADATA, controller) as string;
    const prototype = controller.prototype as object;
    return Object.getOwnPropertyNames(prototype).flatMap((key) => {
      const handler = Object.getOwnPropertyDescriptor(prototype, key)
        ?.value as object;
      const path = Reflect.getMetadata(PATH_METADATA, handler) as
        string | undefined;
      if (path === undefined || key === 'constructor') return [];
      const method =
        RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number];
      const full = `/${[prefix, path]
        .flatMap((part) => part.split('/'))
        .filter((part) => part && part !== 'v1')
        .join('/')}`;
      const pattern = new RegExp(`^${full.replace(/:\w+/g, '[^/]+')}$`);
      const parameters = (Reflect.getMetadata(
        DECORATORS.API_PARAMETERS,
        handler,
      ) ?? []) as Array<{ name: string; in: string }>;
      return [
        {
          name: `${method} ${full}`,
          matches: (m: string, p: string) => m === method && pattern.test(p),
          query: parameters.filter((p) => p.in === 'query').map((p) => p.name),
        },
      ];
    });
  });
}

/** Calls every method with every option, and returns the requests made. */
async function sdkRequests() {
  const requests: Array<{ method: string; url: string }> = [];
  const client = new OamClient({
    baseUrl: 'https://maps.example.org',
    fetch: ((url: string, init: { method: string }) => {
      requests.push({ method: init.method, url });
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    }) as unknown as typeof fetch,
  });
  const at = [12.6392, -8.0028] as const;
  const trip = { from: at, to: [12.65, -7.98] as const };
  const text = { q: 'rue 14', country: 'ml', lang: 'fr', at, limit: 5 };
  const route = {
    ...trip,
    mode: 'motorcycle' as const,
    avoid: ['tolls' as const],
  };
  const time = '2026-12-24T08:00:00Z';

  await Promise.all([
    client.geocode({ ...text, worldwide: true }),
    client.geocodeBatch([text]),
    client.autocomplete({ ...text, worldwide: true }),
    client.reverse(at, { detail: 'address', lang: 'fr' }),
    client.reverseBatch([at]),
    client.validateAddress({ address: 'rue 14', country: 'ml', near: at }),
    client.encodePlusCode(at, { near: at, length: 11 }),
    client.decodePlusCode('JXQW+MV', { near: at }),
    client.geofence({ points: [], zones: [{ id: 'z', center: at }] }),
    client.timeZone(at, { time, lang: 'fr' }),
    client.search({
      q: 'pharmacie',
      country: 'ml',
      near: at,
      radiusMeters: 500,
      limit: 5,
      worldwide: true,
    }),
    client.places({
      country: 'ml',
      area: 'a1',
      locality: 'l1',
      q: 'x',
      category: 'pharmacie',
      source: 'custom',
      near: at,
      radiusMeters: 500,
      bbox: [-8.1, 12.55, -7.9, 12.7],
      openNow: true,
      limit: 5,
      cursor: 'c',
    }),
    client.place('n1'),
    client.categories(),
    client.placesAlongRoute({ coordinates: [] }),
    client.aggregatePlaces({ center: at }),
    client.countries(),
    client.country('ml'),
    client.areas('ml', { level: 2, parent: 'a1', q: 'x', limit: 5 }),
    client.area('bamako'),
    client.localities({
      country: 'ml',
      q: 'x',
      kind: 'QUARTER',
      area: 'a1',
      limit: 5,
      geometry: true,
    }),
    client.locality('l1', { geometry: true }),
    client.directions({ ...route, alternatives: true, departureTime: time }),
    client.directions({ ...route, via: [at] }),
    client.navigation({
      ...route,
      lang: 'fr',
      departureTime: time,
      destinationName: 'X',
    }),
    client.eta({ ...route, departAt: time }),
    client.matrix({
      origins: [at],
      destinations: [at],
      mode: 'driving',
      departureTime: time,
    }),
    client.mapMatching({ path: [at, at] }),
    client.optimize({ waypoints: [at, at] }),
    client.optimizeFleet({ vehicles: [], stops: [] }),
    client.nearest(at, { mode: 'driving', number: 2 }),
    client.isochrone({
      center: at,
      contours: [5],
      mode: 'driving',
      departureTime: time,
    }),
    client.mapStyles(),
    client.mapMetadata(),
    client.offlinePacks(),
    client.capabilities(),
    client.health(),
  ]);
  for (const url of [
    client.styleUrl('light', { lang: 'fr' }),
    client.staticMapUrl({
      center: at,
      zoom: 13,
      size: '600x400',
      theme: 'dark',
      format: 'png',
      scale: 2,
      quality: 90,
      markers: ['12.6392,-8.0028'],
      path: [at, at],
    }),
    client.pmtilesUrl(),
    client.offlinePackDownloadUrl('bamako'),
    client.offlinePackSearchUrl('bamako'),
  ]) {
    requests.push({ method: 'GET', url });
  }
  return requests.map(({ method, url }) => {
    const parsed = new URL(url);
    return {
      method,
      path: parsed.pathname.replace(/^\/v1/, ''),
      query: [...parsed.searchParams.keys()].sort(),
    };
  });
}

describe('SDK methods', () => {
  it('has a method for every route, with every query parameter', async () => {
    const requests = await sdkRequests();
    const actual: Record<string, string[] | undefined> = {};
    const expected: Record<string, string[]> = {};
    const routes = serverRoutes();
    const names = new Set(routes.map(({ name }) => name));
    for (const route of routes) {
      if (SERVED_OTHERWISE.includes(route.name)) continue;
      // `/places/categories` also matches `/places/:idOrSlug`: exact path first,
      // then a request that is not the exact path of another route.
      const exact = requests.filter(
        (r) => route.name === `${r.method} ${r.path}`,
      );
      const made =
        exact.length > 0
          ? exact
          : requests.filter(
              (r) =>
                route.matches(r.method, r.path) &&
                !names.has(`${r.method} ${r.path}`),
            );
      expected[route.name] = route.query.sort();
      // Two methods may share a route, each with some of its parameters.
      actual[route.name] =
        made.length > 0
          ? [...new Set(made.flatMap(({ query }) => query))].sort()
          : undefined;
    }
    expect(Object.keys(expected).length).toBeGreaterThan(30);
    expect(actual).toEqual(expected);
  });
});
