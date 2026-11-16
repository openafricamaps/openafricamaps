import { NotImplementedException } from '@nestjs/common';
import { GeoJobType } from '@prisma/client';

/** What an operator needs to know about each job type. */
export const JOB_TYPE_AVAILABILITY: Record<
  GeoJobType,
  { available: boolean; label: string; reason?: string }
> = {
  IMPORT_COUNTRY: {
    available: true,
    label: 'Country import (boundaries, localities, places)',
  },
  UPDATE_BOUNDARIES: {
    available: false,
    label: 'Boundaries update',
    reason: 'Run a country import limited to boundaries instead.',
  },
  REBUILD_SEARCH_INDEX: {
    available: false,
    label: 'Search index rebuild',
    reason: 'Not implemented yet.',
  },
  VALIDATE_DATA: {
    available: false,
    label: 'Data checks',
    reason: 'Not implemented yet.',
  },
  REBUILD_ROUTING: {
    available: false,
    label: 'Routing rebuild',
    reason: 'Moves to the import worker (refactoring phase 4).',
  },
  BUILD_TILES: {
    available: false,
    label: 'Basemap build',
    reason: 'Moves to the import worker (refactoring phase 5).',
  },
};

/** Refuses a job type that has no implementation, with 501 (not 400). */
export function assertJobTypeAvailable(type: GeoJobType) {
  const availability = JOB_TYPE_AVAILABILITY[type];
  if (availability?.available) return;
  throw new NotImplementedException(
    availability?.reason ?? 'This operation is not available yet.',
  );
}
