import { cityMapImage, currentFrame } from '@/server/city-map';

export const dynamic = 'force-dynamic';

/** L'image de la ville pour l'accueil. `cadre` ne sert qu'à renouveler le cache du navigateur. */
export async function GET(request: Request) {
  const theme = new URL(request.url).searchParams.get('theme') === 'dark' ? 'dark' : 'light';
  try {
    const image = await cityMapImage(theme, await currentFrame());
    return new Response(new Uint8Array(image), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
    });
  } catch {
    // La page garde son fond uni.
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
