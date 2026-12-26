import type { PrismaService } from '../../prisma/prisma.service';
import type { LatLng } from '../coordinates';
import {
  serializeCountry,
  PUBLIC_COUNTRY_SELECT,
  type PublicCountry,
} from '../serializers/geography.serializer';

/** Countries served by the API: those whose data is READY. */
export async function loadPublicCountries(
  prisma: PrismaService,
): Promise<PublicCountry[]> {
  const rows = await prisma.country.findMany({
    where: { status: 'READY' },
    select: PUBLIC_COUNTRY_SELECT,
    orderBy: { name: 'asc' },
  });

  const centroids = await centroidsByCountry(
    prisma,
    rows.map((r) => r.id),
  );
  return rows.map((r) => serializeCountry(r, centroids.get(r.id) ?? null));
}

/** `centroid` est une colonne PostGIS : elle exige du SQL brut. */
async function centroidsByCountry(
  prisma: PrismaService,
  ids: string[],
): Promise<Map<string, LatLng>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.$queryRaw<
    Array<{ id: string; lat: number | null; lng: number | null }>
  >`
    SELECT id,
           ST_Y(centroid::geometry) AS lat,
           ST_X(centroid::geometry) AS lng
    FROM countries
    WHERE id = ANY(${ids}) AND centroid IS NOT NULL
  `;
  return new Map(
    rows
      .filter((r) => r.lat !== null && r.lng !== null)
      .map((r) => [
        r.id,
        { latitude: Number(r.lat), longitude: Number(r.lng) },
      ]),
  );
}
