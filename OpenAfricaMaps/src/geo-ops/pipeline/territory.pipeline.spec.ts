import { ValidationPipe } from '@nestjs/common';
import * as extracts from '../../sync/pbf/extract';
import * as tools from '../../tools/tool-runner';
import { PLACE_SELECTORS } from '../catalog/place-selectors';
import { StartImportDto } from '../dto/geo-ops.dto';
import * as localities from '../engines/osm2pgsql/staging-localities.import';
import * as staging from '../engines/osm2pgsql/staging-loader';
import * as streets from '../engines/osm2pgsql/staging-streets.import';
import * as context from './import-context';
import * as resume from './import-resume';
import type { PipelineDeps } from './pipeline.deps';
import {
  runTerritoryImport,
  territoryImportParams,
} from './territory.pipeline';

function boundariesOnlyJob() {
  const steps: Record<string, string> = {};
  const importBoundariesForCountry = jest.fn().mockResolvedValue('180 areas');
  const run = jest.fn();
  const count = () => Promise.resolve(1);
  const deps = {
    jobs: {
      findOne: () =>
        Promise.resolve({ countryId: 'ml', params: { boundariesOnly: true } }),
    },
    progress: {
      setStep: (_job: string, key: string, status: string) => {
        steps[key] = status;
        return Promise.resolve();
      },
      mergeStats: () => Promise.resolve(),
    },
    logs: { log: () => Promise.resolve() },
    boundaries: { importBoundariesForCountry },
    placesEngine: { run },
    prisma: {
      place: { count },
      street: { count },
      adminArea: { count },
      locality: { count },
      country: { updateMany: jest.fn(), update: jest.fn() },
    },
  } as unknown as PipelineDeps;
  return { deps, steps, importBoundariesForCountry, run };
}

describe('Import of a whole country', () => {
  afterEach(() => jest.restoreAllMocks());

  it('counts the localities of the country before placing points in them', async () => {
    jest.spyOn(tools, 'prepareTools').mockResolvedValue(undefined);
    jest.spyOn(context, 'buildContext').mockResolvedValue({
      region: 'africa/djibouti',
      log: jest.fn(),
    } as never);
    jest.spyOn(extracts, 'ensureExtract').mockResolvedValue({
      region: 'africa/djibouti',
      timestamp: new Date('2026-12-30T23:53:26Z'),
      downloaded: true,
    } as never);
    jest.spyOn(resume, 'rememberExtract').mockResolvedValue(undefined);
    jest.spyOn(resume, 'finishedSteps').mockResolvedValue(new Set());
    jest.spyOn(staging, 'loadIntoStaging').mockResolvedValue(undefined);
    jest.spyOn(localities, 'importLocalities').mockResolvedValue(undefined);
    jest.spyOn(streets, 'importStreets').mockResolvedValue(undefined);

    const order: string[] = [];
    const count = () => Promise.resolve(140);
    await runTerritoryImport(
      {
        jobs: { findOne: () => Promise.resolve({ countryId: 'dj' }) },
        progress: {
          setStep: () => Promise.resolve(),
          mergeStats: () => Promise.resolve(),
        },
        logs: { log: () => Promise.resolve() },
        boundaries: {
          importBoundariesForCountry: () => {
            order.push('boundaries');
            return Promise.resolve('140 area(s) imported');
          },
        },
        placesEngine: {
          run: () => {
            order.push('places read');
            return Promise.resolve({});
          },
        },
        prisma: {
          place: { count },
          street: { count },
          adminArea: { count },
          locality: { count },
          country: { updateMany: jest.fn(), update: jest.fn() },
          $executeRawUnsafe: (sql: string) => {
            const table = /^ANALYZE (\w+)/.exec(sql)?.[1];
            if (table) order.push(table);
            return Promise.resolve(0);
          },
        },
      } as unknown as PipelineDeps,
      'job',
    );
    expect(order).toEqual([
      'boundaries',
      'localities',
      'streets',
      'places read',
      'places',
    ]);
  });
});

describe('Country import: whole country, or boundaries only', () => {
  it('imports the whole country unless boundaries alone are asked for', () => {
    expect(territoryImportParams(null).boundariesOnly).toBe(false);
    expect(territoryImportParams({ skipFollowUps: true }).boundariesOnly).toBe(
      false,
    );
    expect(territoryImportParams({ boundariesOnly: true }).boundariesOnly).toBe(
      true,
    );
  });

  it('re-imports boundaries and leaves everything else untouched', async () => {
    const job = boundariesOnlyJob();
    await runTerritoryImport(job.deps, 'job');

    expect(job.importBoundariesForCountry).toHaveBeenCalledWith(
      'ml',
      expect.objectContaining({ force: true }),
    );
    expect(job.run).not.toHaveBeenCalled();
    expect(job.steps).toEqual({
      boundaries: 'done',
      download: 'skipped',
      staging: 'skipped',
      localities: 'skipped',
      streets: 'skipped',
      places: 'skipped',
      stats: 'done',
    });
  });

  it('fails when their file is not received, instead of doing nothing', async () => {
    const job = boundariesOnlyJob();
    job.importBoundariesForCountry.mockRejectedValue(new Error('no file'));
    await expect(runTerritoryImport(job.deps, 'job')).rejects.toThrow(
      'no file',
    );
    expect(job.steps).toEqual({ boundaries: 'failed' });
  });

  it('refuses the former list of datasets', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    });
    const body = { type: 'body' as const, metatype: StartImportDto };
    await expect(
      pipe.transform({ datasets: ['places.pharmacies'] }, body),
    ).rejects.toThrow();
    await expect(pipe.transform({}, body)).resolves.toEqual({});
  });

  it('lists each kind of place once', () => {
    expect(new Set(PLACE_SELECTORS).size).toBe(PLACE_SELECTORS.length);
    expect(PLACE_SELECTORS).toContain('amenity=pharmacy');
  });
});
