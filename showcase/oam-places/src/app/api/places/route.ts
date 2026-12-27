import { z } from 'zod';
import { findSection } from '@/domain/categories';
import { centerOf } from '@/domain/place';
import { bounds, position, read } from '@/server/api';
import { directory } from '@/sources/directory';
import { SourceUnavailable } from '@/sources/place-source';

const params = z.object({
  bounds,
  /** Départ des distances ; le milieu de la zone sans cela. */
  near: position.optional(),
  section: z.string().max(60).optional(),
  locality: z.string().max(60).optional(),
  q: z.string().trim().max(80).optional(),
  open: z.literal('1').optional(),
  cursor: z.string().max(4000).optional(),
});

/** Lieux d'une zone de la carte, du plus proche au plus loin. */
export const GET = read(params, async (query) => {
  const section = findSection(query.section);
  const [page, total] = await Promise.all([
    directory.list(
      {
        near: query.near ?? centerOf(query.bounds),
        bounds: query.bounds,
        categories: section?.categories,
        localityId: query.locality,
        text: query.q || undefined,
        openNow: query.open === '1',
        limit: 40,
      },
      query.cursor,
    ),
    // Le total du service ne tient compte ni du texte, ni du quartier, ni des horaires.
    query.cursor || query.q || query.locality || query.open ? null : zoneTotal(query.bounds, section?.categories),
  ]);
  return { ...page, total };
});

async function zoneTotal(zone: z.infer<typeof bounds>, categories?: readonly string[]) {
  try {
    const counts = await directory.count({ bounds: zone });
    return Object.entries(counts).reduce(
      (sum, [slug, n]) => (!categories || categories.includes(slug) ? sum + n : sum),
      0,
    );
  } catch (error) {
    if (error instanceof SourceUnavailable) return null;
    throw error;
  }
}
