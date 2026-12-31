import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { PublicErrorCode } from '../public-api.errors';
import { findArea, listAreas } from './admin-areas.query';
import { geofence } from './geofence.query';
import { findLocality, listLocalities } from './localities.query';

/** A database without any served country; keeps what it was asked. */
function database() {
  const sql: string[] = [];
  const where: unknown[] = [];
  const findFirst = (query: { where: unknown }) => {
    where.push(query.where);
    return Promise.resolve(null);
  };
  const $queryRaw = (strings: TemplateStringsArray, ...values: unknown[]) => {
    sql.push(Prisma.sql(strings, ...values).sql);
    return Promise.resolve([]);
  };
  const prisma = {
    country: { findFirst },
    adminArea: { findFirst },
    $queryRaw,
  } as unknown as PrismaService;
  return { prisma, sql, where };
}

const notFound = { code: PublicErrorCode.RESOURCE_NOT_FOUND };
const READY_ONLY = /JOIN countries c ON .* AND c\.status = 'READY'/;

describe('a country that is hidden or not imported yet', () => {
  it('does not give its areas', async () => {
    const { prisma, where } = database();

    await expect(
      listAreas(prisma, { countryCode: 'ml', limit: 5 }),
    ).rejects.toMatchObject(notFound);
    await expect(findArea(prisma, 'bamako')).rejects.toMatchObject(notFound);
    expect(where).toEqual([
      expect.objectContaining({ status: 'READY' }),
      expect.objectContaining({ country: { status: 'READY' } }),
    ]);
  });

  it('does not give its localities, nor its areas to geofencing', async () => {
    const { prisma, sql } = database();

    await listLocalities(prisma, { limit: 5 });
    await expect(findLocality(prisma, 'loc_1', false)).rejects.toMatchObject(
      notFound,
    );
    await expect(
      geofence(prisma, {
        points: [{ latitude: 12.6, longitude: -8 }],
        zones: [{ id: 'z', area: 'bamako' }],
      }),
    ).rejects.toMatchObject(notFound);

    expect(sql).toHaveLength(3);
    for (const query of sql) expect(query).toMatch(READY_ONLY);
  });
});
