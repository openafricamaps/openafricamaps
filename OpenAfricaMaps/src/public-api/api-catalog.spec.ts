import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DECORATORS } from '@nestjs/swagger';
import { currentAddress } from '../bootstrap/former-addresses';
import { API, API_FAMILIES, PUBLIC_API_RESOURCES } from './api-catalog';
import { PUBLIC_API_CONTROLLERS } from './public-api.controllers';

interface Route {
  method: string;
  path: string;
  tags: string[];
}

/** Routes in registration order: the first that matches answers. */
const ROUTES: Route[] = PUBLIC_API_CONTROLLERS.flatMap((controller) => {
  const prefix = Reflect.getMetadata(PATH_METADATA, controller) as string;
  const classTags = (Reflect.getMetadata(DECORATORS.API_TAGS, controller) ??
    []) as string[];
  const prototype = controller.prototype as unknown as Record<string, object>;
  return Object.getOwnPropertyNames(prototype).flatMap((key) => {
    if (key === 'constructor') return [];
    const handler = prototype[key];
    const path = Reflect.getMetadata(PATH_METADATA, handler) as
      string | undefined;
    if (path === undefined) return [];
    const parts = [prefix, path].flatMap((part) => part.split('/'));
    return {
      method:
        RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number],
      path: `/v1/${parts.filter((part) => part && part !== 'v1').join('/')}`,
      tags: [
        ...classTags,
        ...((Reflect.getMetadata(DECORATORS.API_TAGS, handler) ??
          []) as string[]),
      ],
    };
  });
});

const pattern = (path: string) =>
  new RegExp(`^${path.replace(/:\w+/g, '[^/]+').replace(/\./g, '\\.')}$`);
const answering = (address: string) =>
  ROUTES.filter(({ path }) => pattern(path).test(address));

const LISTED = API_FAMILIES.flatMap(({ apis }) =>
  apis.flatMap(({ name, resources }) =>
    Object.values(resources).map((address) => ({
      name,
      address: address.split('?')[0].replace(/\{\w+\}/g, 'x'),
    })),
  ),
);

describe('API catalog', () => {
  it('lists every route, under the product that documents it', () => {
    for (const route of ROUTES) {
      expect(route.tags).toHaveLength(1);
      if (route.tags[0] === API.service) continue;
      const listed = LISTED.filter(
        ({ address }) =>
          // Packs are listed once; their files hang below.
          pattern(route.path).test(address) ||
          route.path.startsWith(`${address}/:`),
      );
      expect([route.path, listed.map(({ name }) => name)]).toEqual([
        route.path,
        expect.arrayContaining(route.tags),
      ]);
    }
  });

  it('lists only addresses that answer, not hidden by another route', () => {
    for (const { name, address } of LISTED) {
      const [first] = answering(address);
      expect([address, first?.tags]).toEqual([address, [name]]);
    }
  });

  it('places every address under its family', () => {
    for (const { name, apis } of API_FAMILIES) {
      for (const { resources } of apis) {
        for (const address of Object.values(resources)) {
          expect(address).toMatch(new RegExp(`^/v1/${name.toLowerCase()}\\b`));
        }
      }
    }
  });

  it('gives each resource its own name', () => {
    const names = API_FAMILIES.flatMap(({ apis }) =>
      apis.flatMap(({ resources }) => Object.keys(resources)),
    );
    expect(new Set(names).size).toBe(names.length);
    expect(Object.keys(PUBLIC_API_RESOURCES)).toHaveLength(names.length + 2);
  });
});

describe('former addresses', () => {
  it.each([
    ['/v1/geocode?q=badala', '/v1/places/geocode?q=badala'],
    ['/v1/geocode/reverse?at=1,2', '/v1/places/geocode/reverse?at=1,2'],
    ['/v1/geocode/autocomplete?q=b', '/v1/places/autocomplete?q=b'],
    ['/v1/search?q=x', '/v1/places/search?q=x'],
    ['/v1/countries/ml/areas', '/v1/regions/countries/ml/areas'],
    ['/v1/tiles/basemap/1/2/3.pbf', '/v1/maps/tiles/basemap/1/2/3.pbf'],
    ['/v1/offline/packs', '/v1/maps/offline/packs'],
    ['/v1/navigation?from=1,2', '/v1/routes/navigation?from=1,2'],
  ])('%s leads to %s', (former, current) => {
    expect(currentAddress(former)).toBe(current);
    expect(answering(current.split('?')[0])).not.toHaveLength(0);
  });

  it.each([
    '/v1/places?q=x',
    '/v1/maps/styles',
    '/v1/routes/directions',
    '/v1/admin/geo/countries',
    '/v1/searching',
    '/v1',
  ])('leaves %s as it is', (address) => {
    expect(currentAddress(address)).toBeNull();
  });
});
