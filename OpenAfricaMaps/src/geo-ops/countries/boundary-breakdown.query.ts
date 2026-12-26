import { PrismaService } from '../../prisma/prisma.service';

/** État de chaque niveau administratif, pour la section « Limites ». */
export async function boundaryBreakdown(
  prisma: PrismaService,
  countryId: string,
) {
  const rows = await prisma.adminArea.groupBy({
    by: ['level'],
    where: { countryId },
    _count: { _all: true },
  });

  const localities = await prisma.locality.count({
    where: { countryId },
  });

  const levels = rows
    .map((row) => ({
      level: row.level,
      count: row._count._all,
    }))
    .sort((a, b) => a.level - b.level);

  return { levels, localities };
}
