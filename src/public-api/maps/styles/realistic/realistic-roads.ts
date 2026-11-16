import {
  DEFAULT_REALISTIC_ROAD_OPTIONS,
  type RealisticRoadOptions,
} from './road-classes';
import { roadMarkingLayers } from './road-markings.layers';
import { roadSurfaceLayers } from './road-surface.layers';

/** Couches routières « goudron réaliste » (voir `road-classes.ts`), dans l'ordre de rendu. */
export function realisticRoadLayers(
  options: RealisticRoadOptions = DEFAULT_REALISTIC_ROAD_OPTIONS,
): unknown[] {
  return [...roadSurfaceLayers(), ...roadMarkingLayers(options)];
}
