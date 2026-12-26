import type { PrismaService } from '../../prisma/prisma.service';
import type { RoutePoint } from './routing.types';

/** IANA timezone of the installed country containing `point`, if any. */
export async function timezoneAt(
  prisma: PrismaService,
  point: RoutePoint,
): Promise<string | undefined> {
  return (await countryTimezoneAt(prisma, point))?.timezone ?? undefined;
}

export async function countryTimezoneAt(
  prisma: PrismaService,
  point: RoutePoint,
): Promise<
  { code: string; name: string; timezone: string | null } | undefined
> {
  const rows = await prisma.$queryRaw<
    Array<{ code: string; name: string; timezone: string | null }>
  >`
    SELECT c.code, c.name, c.timezone
      FROM countries c
     WHERE c.status = 'READY'
       AND ST_Covers(
             coalesce(c.boundary, c.bbox),
             ST_SetSRID(ST_MakePoint(${point.longitude}, ${point.latitude}), 4326)
           )
     ORDER BY (c.boundary IS NOT NULL) DESC
     LIMIT 1
  `;
  return rows[0];
}
