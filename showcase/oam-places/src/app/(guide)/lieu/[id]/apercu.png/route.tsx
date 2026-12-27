import { categoryName } from '@/domain/categories';
import { city } from '@/lib/env';
import { findPlace } from '@/server/place-page';
import { shareImage } from '@/server/share-image';

/**
 * Image de partage d'une fiche. C'est une route, et non un fichier
 * `opengraph-image` : Next.js ne reprend pas l'image d'un segment parent quand
 * la page écrit ses propres métadonnées, et refuse ce fichier dans `[[...slug]]`.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const place = await findPlace(decodeURIComponent((await params).id));
  if (!place || typeof place === 'string') {
    return shareImage({ title: `${city().name}, quartier par quartier`, detail: 'Le guide de quartier' });
  }
  return shareImage({
    title: place.name,
    detail: [categoryName(place.category), place.locality?.name, city().name].filter(Boolean).join(', '),
  });
}
