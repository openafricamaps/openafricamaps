import type { PrismaService } from '../../prisma/prisma.service';
import type { GeoJobLifecycleService } from './geo-job-lifecycle.service';
import {
  GeoJobRecoveryService,
  HEARTBEAT_MS,
  INTERRUPTED,
} from './geo-job-recovery.service';

describe('GeoJobRecoveryService', () => {
  const findMany = jest.fn();
  const updateMany = jest.fn();
  const fail = jest.fn();
  const recovery = new GeoJobRecoveryService(
    { geoJob: { findMany, updateMany } } as unknown as PrismaService,
    { fail } as unknown as GeoJobLifecycleService,
  );

  it('fails the jobs nobody runs any more, so that the next ones can start', async () => {
    findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    expect(await recovery.releaseOrphans()).toBe(2);
    expect(fail.mock.calls).toEqual([
      ['a', INTERRUPTED],
      ['b', INTERRUPTED],
    ]);
  });

  it('leaves the job of another worker alone, even after several missed signs', async () => {
    findMany.mockResolvedValue([]);
    await recovery.releaseOrphans();
    const [{ where }] = findMany.mock.lastCall as [
      { where: { status: string; updatedAt: { lt: Date } } },
    ];
    expect(where.status).toBe('RUNNING');
    expect(Date.now() - where.updatedAt.lt.getTime()).toBeGreaterThan(
      5 * HEARTBEAT_MS,
    );
  });

  it('only says that a job is alive while it runs', async () => {
    await recovery.beat('a');
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a', status: 'RUNNING' } }),
    );
  });
});
