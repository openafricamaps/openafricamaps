import { PrismaService } from '../../prisma/prisma.service';
import { PUBLIC_PLACE_SELECT } from '../serializers/place-select';
import {
  serializePlace,
  type PublicPlace,
} from '../serializers/place.serializer';
import { encodeCursor } from '../pagination';
import type { PlacePage } from './place-query.types';

/** Identifiant retenu et sa valeur de tri (distance ou pertinence), reprise par le curseur. */
export interface RankedPlaceRow {
  id: string;
  sort: number | null;
}

/**
 * Deuxième temps : on ne charge les champs complets que des lignes retenues.
 *
 * La requête spatiale ne remonte que des identifiants et une distance ; c'est
 * Prisma qui hydrate ensuite, ce qui évite de dupliquer la sélection publique
 * en SQL brut — et donc d'y oublier un champ le jour où elle évolue.
 */
export async function hydratePlacePage(
  prisma: PrismaService,
  rows: RankedPlaceRow[],
  limit: number,
  distanceOf: (row: RankedPlaceRow) => number | undefined,
): Promise<PlacePage> {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  if (page.length === 0) return { places: [], nextCursor: null };

  const records = await prisma.place.findMany({
    where: { id: { in: page.map((r) => r.id) } },
    select: PUBLIC_PLACE_SELECT,
  });
  const byId = new Map(records.map((r) => [r.id, r]));

  const places = page
    .map((row) => {
      const record = byId.get(row.id);
      return record ? serializePlace(record, distanceOf(row)) : null;
    })
    .filter((p): p is PublicPlace => p !== null);

  const last = page[page.length - 1];
  const nextCursor = hasMore
    ? encodeCursor({
        id: last.id,
        ...(last.sort !== null ? { sort: last.sort } : {}),
      })
    : null;

  return { places, nextCursor };
}
