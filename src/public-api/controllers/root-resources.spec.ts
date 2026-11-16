import 'reflect-metadata';
import { PATH_METADATA } from '@nestjs/common/constants';
import { PUBLIC_API_CONTROLLERS } from '../public-api.controllers';
import { PUBLIC_API_RESOURCES } from './root-resources';

describe('GET /v1 resource list', () => {
  const listed = Object.values(PUBLIC_API_RESOURCES).map(
    (path) => path.split('?')[0],
  );

  it('lists every public controller', () => {
    const prefixes = PUBLIC_API_CONTROLLERS.map(
      (controller) => Reflect.getMetadata(PATH_METADATA, controller) as string,
    ).filter((path) => path && path !== '/');
    for (const prefix of prefixes) {
      expect(listed.some((path) => path.startsWith(`/v1/${prefix}`))).toBe(
        true,
      );
    }
  });

  it('only lists /v1 paths', () => {
    for (const path of listed) expect(path.startsWith('/v1/')).toBe(true);
  });
});
