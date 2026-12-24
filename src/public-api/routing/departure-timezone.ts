import type { PrismaService } from '../../prisma/prisma.service';
import type { RoutePoint } from './routing.types';

/** IANA timezone of the installed country containing `point`, if any. */
export async function timezoneAt(
  prisma: PrismaService,
  point: RoutePoint,
): Promise<string | undefined> {
  const rows = await prisma.$queryRaw<Array<{ timezone: string | null }>>`
    SELECT c.timezone
      FROM countries c
     WHERE c.status = 'READY'
       AND ST_Covers(
             coalesce(c.boundary, c.bbox),
             ST_SetSRID(ST_MakePoint(${point.longitude}, ${point.latitude}), 4326)
           )
     ORDER BY (c.boundary IS NOT NULL) DESC
     LIMIT 1
  `;
  return rows[0]?.timezone ?? undefined;
}
