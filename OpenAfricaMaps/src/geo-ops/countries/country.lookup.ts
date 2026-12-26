import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/** Pays par identifiant ou code ISO (« ml » dans une URL écrite à la main). */
export async function findCountryOrFail(
  prisma: PrismaService,
  countryId: string,
) {
  const country = await prisma.country.findFirst({
    where: { OR: [{ id: countryId }, { code: countryId.toUpperCase() }] },
  });
  if (!country) throw new NotFoundException("Ce pays n'existe pas.");
  return country;
}
