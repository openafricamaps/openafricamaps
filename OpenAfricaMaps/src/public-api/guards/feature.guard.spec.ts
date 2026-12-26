import 'reflect-metadata';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  DISABLED_FEATURES,
  SWITCHABLE_FEATURES,
} from '../../settings/features';
import { applyChosen } from '../../settings/runtime-settings';
import { currentFeatures } from '../controllers/root-capabilities';
import { FEATURE_KEY } from '../decorators/feature.decorator';
import { PUBLIC_API_CONTROLLERS } from '../public-api.controllers';
import { FeatureGuard } from './feature.guard';

/** Every feature named by a public route, on its class or its method. */
const guarded = new Set(
  PUBLIC_API_CONTROLLERS.flatMap((controller) => {
    const prototype = controller.prototype as unknown as Record<string, object>;
    return [
      controller,
      ...Object.getOwnPropertyNames(prototype).map((name) => prototype[name]),
    ].map((target) => Reflect.getMetadata(FEATURE_KEY, target) as string);
  }).filter(Boolean),
);

function contextOf(feature?: string): ExecutionContext {
  const handler = () => undefined;
  if (feature) Reflect.defineMetadata(FEATURE_KEY, feature, handler);
  return {
    getHandler: () => handler,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

describe('FeatureGuard', () => {
  const guard = new FeatureGuard(new Reflector());
  afterEach(() => applyChosen(new Map()));

  it('has a route to close for every switch', () => {
    expect(SWITCHABLE_FEATURES.filter((name) => !guarded.has(name))).toEqual(
      [],
    );
  });

  it('closes only the feature switched off', () => {
    applyChosen(new Map([[DISABLED_FEATURES, 'offlineMaps']]));
    expect(() => guard.canActivate(contextOf('offlineMaps'))).toThrow(
      /offlineMaps/,
    );
    expect(guard.canActivate(contextOf('routing'))).toBe(true);
    expect(guard.canActivate(contextOf())).toBe(true);
  });

  it('announces what is closed', () => {
    applyChosen(new Map([[DISABLED_FEATURES, 'routing,staticMaps']]));
    expect(currentFeatures()).toMatchObject({
      routing: false,
      eta: false,
      staticMapsRaster: false,
      places: true,
      trafficFlow: false,
    });
  });
});
