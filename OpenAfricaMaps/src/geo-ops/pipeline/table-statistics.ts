import type { PrismaService } from '../../prisma/prisma.service';

type CountryTable = 'localities' | 'streets' | 'places';

/**
 * PostgreSQL counts the rows again by itself once a tenth of a table changed.
 * Until then it takes a country just added for an empty one, and reads all its
 * localities to place a single point: 40 ms instead of 0.6 in South Africa.
 * The areas are counted in `writeAdminAreas`, which links the points to them.
 */
export async function refreshStatistics(
  prisma: Pick<PrismaService, '$executeRawUnsafe'>,
  table: CountryTable,
): Promise<void> {
  // This column only: reading the outlines again would take ten seconds.
  await prisma.$executeRawUnsafe(`ANALYZE ${table} ("countryId")`);
}
