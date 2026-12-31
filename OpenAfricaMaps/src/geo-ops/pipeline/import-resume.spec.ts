import type { PrismaService } from '../../prisma/prisma.service';
import { finishedSteps } from './import-resume';

const EXTRACT = new Date('2026-12-30T23:53:26Z');

function kept(
  done: string[],
  previous: { status?: string; params?: object } | null = {},
  timestamp: Date | null = EXTRACT,
) {
  const findFirst = jest.fn().mockResolvedValue(
    previous && {
      status: 'FAILED',
      params: { extractTimestamp: EXTRACT.toISOString() },
      steps: ['localities', 'streets', 'places'].map((key) => ({
        key,
        status: done.includes(key) ? 'done' : 'failed',
      })),
      ...previous,
    },
  );
  const prisma = { geoJob: { findFirst } } as unknown as PrismaService;
  return finishedSteps(prisma, 'job', 'bf', timestamp).then((steps) => [
    ...steps,
  ]);
}

describe('Import that goes on after a failure', () => {
  it('keeps the finished steps, and loads nothing when both are done', async () => {
    await expect(kept(['localities', 'streets'])).resolves.toEqual([
      'localities',
      'streets',
      'staging',
    ]);
    await expect(kept(['localities'])).resolves.toEqual(['localities']);
    await expect(kept([])).resolves.toEqual([]);
  });

  it('does everything again when the data could differ', async () => {
    const done = ['localities', 'streets'];
    const older = { extractTimestamp: '2026-12-23T00:00:00.000Z' };
    await expect(kept(done, null)).resolves.toEqual([]);
    await expect(kept(done, { status: 'COMPLETED' })).resolves.toEqual([]);
    await expect(kept(done, { params: older })).resolves.toEqual([]);
    await expect(
      kept(done, { params: { boundariesOnly: true } }),
    ).resolves.toEqual([]);
    await expect(kept(done, {}, null)).resolves.toEqual([]);
  });
});
