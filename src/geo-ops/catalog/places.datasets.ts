import type { DatasetGroup } from './dataset.types';
import { PLACE_CIVIC_DATASETS } from './place-civic.datasets';
import { PLACE_SERVICE_DATASETS } from './place-service.datasets';

export const PLACES_DATASETS: DatasetGroup = {
  key: 'places',
  label: 'Lieux',
  description:
    'Commerces, services et équipements. Alimente la recherche de lieux et le géocodage.',
  items: [...PLACE_SERVICE_DATASETS, ...PLACE_CIVIC_DATASETS],
};
