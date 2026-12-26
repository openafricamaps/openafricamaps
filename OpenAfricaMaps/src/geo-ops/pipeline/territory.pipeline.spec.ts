import { ValidationPipe } from '@nestjs/common';
import { PLACE_SELECTORS } from '../catalog/place-selectors';
import { StartImportDto } from '../dto/geo-ops.dto';
import type { PipelineDeps } from './pipeline.deps';
import {
  runTerritoryImport,
  territoryImportParams,
} from './territory.pipeline';

function boundariesOnlyJob(deferredToOsm: boolean) {
  const steps: Record<string, string> = {};
  const importBoundariesForCountry = jest
    .fn()
    .mockResolvedValue({ message: '180 areas', deferredToOsm });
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
    const job = boundariesOnlyJob(false);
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

  it('fails when no official source answers, instead of doing nothing', async () => {
    const job = boundariesOnlyJob(true);
    await expect(runTerritoryImport(job.deps, 'job')).rejects.toThrow(
      'No boundaries received',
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
