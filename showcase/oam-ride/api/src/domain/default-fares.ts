import type { FareRule } from '@contract';

/** Tarifs de départ, à ajuster dans la console. Ils n'engagent aucun transporteur. */
export const DEFAULT_FARES: FareRule[] = [
  { kind: 'moto', base: 250, perKm: 100, perMinute: 10, minimum: 500, nightPercent: 25 },
  { kind: 'car', base: 500, perKm: 225, perMinute: 25, minimum: 1000, nightPercent: 25 },
];
