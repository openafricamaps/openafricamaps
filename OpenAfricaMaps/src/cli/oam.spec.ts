import { GeoJobStatus } from '@prisma/client';
import { parseArgs, waitForWorkerJob } from './oam';

describe('oam argument parsing', () => {
  it('defaults to help', () => {
    expect(parseArgs([]).command).toBe('help');
  });

  it('separates arguments, boolean flags and value flags', () => {
    const parsed = parseArgs([
      'add',
      'ml',
      'sn',
      '--schedule',
      'daily',
      '--wait',
    ]);
    expect(parsed.command).toBe('add');
    expect(parsed.args).toEqual(['ml', 'sn']);
    expect(parsed.flags.get('schedule')).toBe('daily');
    expect(parsed.flags.get('wait')).toBe(true);
  });

  it('does not swallow an argument after a boolean flag', () => {
    const parsed = parseArgs(['update', '--force', 'ml']);
    expect(parsed.flags.get('force')).toBe(true);
    expect(parsed.args).toEqual(['ml']);
  });

  it('parses --no-follow-ups on import', () => {
    const parsed = parseArgs(['import', 'ml', '--no-follow-ups', '--wait']);
    expect(parsed.command).toBe('import');
    expect(parsed.args).toEqual(['ml']);
    expect(parsed.flags.get('no-follow-ups')).toBe(true);
    expect(parsed.flags.get('wait')).toBe(true);
  });
});

describe('waitForWorkerJob', () => {
  it('polls until worker completes and reports progress changes once', async () => {
    const snapshots = [
      { type: 'IMPORT_COUNTRY', status: GeoJobStatus.RUNNING, progress: 20 },
      { type: 'IMPORT_COUNTRY', status: GeoJobStatus.RUNNING, progress: 20 },
      { type: 'IMPORT_COUNTRY', status: GeoJobStatus.RUNNING, progress: 75 },
      { type: 'IMPORT_COUNTRY', status: GeoJobStatus.COMPLETED, progress: 100 },
    ];
    let idx = 0;
    const lines: string[] = [];
    const status = await waitForWorkerJob(
      () => Promise.resolve(snapshots[idx++]),
      'job-1',
      { pollMs: 1, onProgress: (line) => lines.push(line) },
    );

    expect(status).toBe(GeoJobStatus.COMPLETED);
    expect(lines).toEqual([
      '  … IMPORT_COUNTRY (running 20%)',
      '  … IMPORT_COUNTRY (running 75%)',
    ]);
  });

  it('returns FAILED when the worker job fails', async () => {
    const status = await waitForWorkerJob(
      () =>
        Promise.resolve({
          type: 'BUILD_TILES',
          status: GeoJobStatus.FAILED,
          progress: 50,
        }),
      'job-2',
      { pollMs: 1, onProgress: () => undefined },
    );

    expect(status).toBe(GeoJobStatus.FAILED);
  });
});
