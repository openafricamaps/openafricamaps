import { GeoJobType } from '@prisma/client';

export type StepStatus = 'pending' | 'running' | 'done' | 'skipped' | 'failed';

export interface JobStep {
  key: string;
  label: string;
  status: StepStatus;
  startedAt?: string;
  endedAt?: string;
  /** Short message shown under the step, e.g. "12,480 places". */
  detail?: string;
}

/**
 * The steps of each job type, declared in one place. Progress is derived from
 * this list; adding a step is one line here.
 */
export const JOB_STEPS: Record<
  GeoJobType,
  Array<{ key: string; label: string }>
> = {
  IMPORT_COUNTRY: [
    { key: 'boundaries', label: 'Administrative boundaries' },
    { key: 'download', label: 'Download of the OSM extract' },
    { key: 'staging', label: 'Load into osm_staging (osm2pgsql)' },
    { key: 'localities', label: 'Cities, villages and neighbourhoods' },
    { key: 'streets', label: 'Named streets' },
    { key: 'places', label: 'Places (points of interest)' },
    { key: 'stats', label: 'Statistics' },
  ],
  UPDATE_BOUNDARIES: [
    { key: 'boundaries', label: 'Administrative boundaries' },
  ],
  REBUILD_SEARCH_INDEX: [{ key: 'index', label: 'Search index' }],
  VALIDATE_DATA: [{ key: 'report', label: 'Data checks' }],
  REBUILD_ROUTING: [
    {
      key: 'merge',
      label: 'Extracts of the imported countries (osmium merge)',
    },
    { key: 'extract', label: 'osrm-extract (one per profile)' },
    { key: 'partition', label: 'osrm-partition' },
    { key: 'customize', label: 'osrm-customize' },
    { key: 'switch', label: 'Switch to the new datasets' },
  ],
  BUILD_TILES: [
    { key: 'source', label: 'Basemap source' },
    {
      key: 'merge',
      label: 'Extracts of the imported countries (osmium merge)',
    },
    { key: 'generate', label: 'Basemap (PMTiles)' },
    { key: 'switch', label: 'Switch to the new basemap' },
  ],
  REFRESH_TRAFFIC: [
    { key: 'prepare', label: 'Copy of the datasets in service' },
    { key: 'customize', label: 'osrm-customize' },
    { key: 'switch', label: 'Switch to the new datasets' },
  ],
};

/** Initial steps of a job, all pending. */
export function initialSteps(type: GeoJobType): JobStep[] {
  return JOB_STEPS[type].map((step) => ({ ...step, status: 'pending' }));
}

/** Progress in percent, derived from the steps, never set by hand. */
export function progressFromSteps(steps: JobStep[]): number {
  if (steps.length === 0) return 0;
  const finished = steps.filter(
    (step) => step.status === 'done' || step.status === 'skipped',
  ).length;
  return Math.round((finished / steps.length) * 100);
}
