import { setting } from './runtime-settings';

/** Features an operator can switch off (`PATCH /v1/admin/console/settings`). */
export const SWITCHABLE_FEATURES = [
  'routing',
  'navigation',
  'routeOptimization',
  'matrix',
  'isochrone',
  'mapMatching',
  'batchGeocoding',
  'addressValidation',
  'geofencing',
  'adminAreas',
  'staticMaps',
  'offlineMaps',
] as const;
export type SwitchableFeature = (typeof SWITCHABLE_FEATURES)[number];

/** Off as soon as the feature it needs is off. */
const NEEDS: Partial<Record<string, SwitchableFeature>> = {
  navigation: 'routing',
  routeOptimization: 'routing',
  matrix: 'routing',
  isochrone: 'routing',
  mapMatching: 'routing',
  eta: 'routing',
  nearest: 'routing',
  staticMapsRaster: 'staticMaps',
};

/** Name of the row that lists the features switched off. */
export const DISABLED_FEATURES = 'DISABLED_FEATURES';

export function disabledFeatures(
  raw: string | undefined = setting(DISABLED_FEATURES),
): SwitchableFeature[] {
  const names = (raw ?? '').split(',');
  return SWITCHABLE_FEATURES.filter((feature) => names.includes(feature));
}

export function isFeatureOn(feature: string): boolean {
  const off: readonly string[] = disabledFeatures();
  const needed = NEEDS[feature];
  return !off.includes(feature) && !(needed && off.includes(needed));
}
