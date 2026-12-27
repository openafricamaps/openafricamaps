import type { MetadataRoute } from 'next';
import { ALL_SECTIONS } from '@/domain/categories';
import { placePath } from '@/domain/place';
import { env } from '@/lib/env';
import { localities } from '@/server/guide-index';
import { recentPlaces } from '@/server/recent';

export const dynamic = 'force-dynamic';

/**
 * Le sommaire, les rubriques, les quartiers et les lieux nés ici. Les fiches
 * d'OpenAfricaMaps se découvrent par leurs liens : les énumérer toutes
 * demanderait un parcours complet du service à chaque visite de robot.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env().APP_URL;
  const [areas, places] = await Promise.all([localities(), recentPlaces(1000)]);
  return [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/quartiers`, changeFrequency: 'weekly' },
    { url: `${base}/a-propos`, changeFrequency: 'yearly' },
    ...ALL_SECTIONS.map((section) => ({ url: `${base}/carte?rubrique=${section.slug}` })),
    ...areas.map((area) => ({ url: `${base}/carte?quartier=${encodeURIComponent(area.id)}` })),
    ...places
      .filter((place) => !place.isDemo)
      .map((place) => ({ url: `${base}${placePath(place)}`, lastModified: place.updatedAt })),
  ];
}
