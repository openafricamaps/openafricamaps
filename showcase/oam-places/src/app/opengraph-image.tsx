import { city } from '@/lib/env';
import { shareImage, shareImageSize } from '@/server/share-image';

// Le nom de la ville est lu au démarrage, pas à la construction.
export const dynamic = 'force-dynamic';
export const size = shareImageSize;
export const contentType = 'image/png';
export const alt = 'OAM-Places, le guide de quartier';

export default function Image() {
  return shareImage({
    title: `${city().name}, quartier par quartier`,
    detail: 'Restaurants, pharmacies, santé, banques, commerces',
  });
}
