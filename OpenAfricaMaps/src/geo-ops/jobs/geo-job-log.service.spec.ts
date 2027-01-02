import type { PrismaService } from '../../prisma/prisma.service';
import { GeoJobLogService, type JobLogEntry } from './geo-job-log.service';

/** A base with one job, whose answers take a moment. */
function serviceWith(job: { logs: JobLogEntry[] }, fails = 0) {
  const later = () => new Promise((resolve) => setImmediate(resolve));
  const geoJob = {
    findUnique: async () => {
      await later();
      if (fails-- > 0) throw new Error('no connection');
      return { logs: job.logs };
    },
    update: async ({ data }: { data: { logs: JobLogEntry[] } }) => {
      await later();
      job.logs = data.logs;
    },
  };
  return new GeoJobLogService({ geoJob } as unknown as PrismaService);
}

describe('GeoJobLogService', () => {
  it('keeps every line written at the same time, in order', async () => {
    const job = { logs: [] as JobLogEntry[] };
    const service = serviceWith(job);
    await Promise.all(['one', 'two', 'three'].map((m) => service.log('j', m)));
    expect(job.logs.map(({ message }) => message)).toEqual([
      'one',
      'two',
      'three',
    ]);
  });

  it('goes on after a line that could not be written', async () => {
    const job = { logs: [] as JobLogEntry[] };
    const service = serviceWith(job, 1);
    await expect(service.log('j', 'lost')).rejects.toThrow('no connection');
    await service.log('j', 'kept');
    expect(job.logs.map(({ message }) => message)).toEqual(['kept']);
  });
});
