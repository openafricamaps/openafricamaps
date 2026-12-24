import { Prisma } from '@prisma/client';

/**
 * Rang d'un repère : la distance, réduite par la notoriété du lieu.
 *
 * Le plus proche n'est pas le plus parlant : un hôpital à 60 m situe mieux
 * qu'une boutique à 30 m. À notoriété égale, la distance décide ; un lieu
 * noté 40 est préféré jusqu'à trois fois plus loin qu'un lieu noté 0.
 */
export function landmarkRank(distance: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`${distance} / (1 + p."prominenceScore" / 20)`;
}
