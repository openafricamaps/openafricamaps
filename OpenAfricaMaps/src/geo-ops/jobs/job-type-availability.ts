import { GeoJobType } from '@prisma/client';

/** The job types an operator can start, as listed by the admin API. */
export const JOB_TYPE_AVAILABILITY: Record<
  GeoJobType,
  { available: true; label: string }
> = {
  IMPORT_COUNTRY: {
    available: true,
    label: 'Country import (boundaries, localities, places)',
  },
  REBUILD_ROUTING: {
    available: true,
    label: 'Routing rebuild (all imported countries, every profile)',
  },
  BUILD_TILES: {
    available: true,
    label: 'Basemap build (all imported countries)',
  },
  REFRESH_TRAFFIC: {
    available: true,
    label: 'Traffic speeds refresh (datasets in service, every profile)',
  },
};
