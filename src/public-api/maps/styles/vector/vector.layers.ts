import type { Palette } from '../palette';
import { vectorBaseLayers } from './base.layers';
import { vectorBoundariesLayers } from './boundaries.layers';
import { vectorLabelsLayers } from './labels.layers';
import { vectorRoadsLayers } from './roads.layers';

/**
 * Couches vectorielles communes aux styles clair et sombre.
 *
 * L'ORDRE EST LE RENDU : une couche déclarée après en recouvre une autre. Les
 * étiquettes viennent donc toujours en dernier, et les bâtiments avant les
 * routes — sans quoi une rue disparaîtrait sous un immeuble.
 */
export function vectorLayers(palette: Palette): unknown[] {
  return [
    ...vectorBaseLayers(palette),
    ...vectorRoadsLayers(palette),
    ...vectorBoundariesLayers(palette),
    ...vectorLabelsLayers(palette),
  ];
}
