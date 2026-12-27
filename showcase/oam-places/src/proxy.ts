import { NextResponse, type NextRequest } from 'next/server';

const origin = (url: string | undefined) => {
  try {
    return url ? new URL(url).origin : '';
  } catch {
    return '';
  }
};

/**
 * Pose la politique de sécurité du contenu, avec un nonce par réponse. La
 * carte a besoin de `worker-src blob:`, d'images `data:` et `blob:`, et du
 * serveur OpenAfricaMaps dans `connect-src`.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const maps = origin(process.env.OAM_PUBLIC_URL || process.env.OAM_URL);
  const policy = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // Les positions et les tailles calculées passent par des attributs `style`.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${maps}`,
    `font-src 'self'`,
    `connect-src 'self' ${maps}${dev ? ' ws:' : ''}`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');

  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  // Ici et non dans `next.config.ts`, figé à la construction : l'image Docker
  // ne connaît son adresse qu'au démarrage.
  if (process.env.APP_URL?.startsWith('https://')) {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)',
      missing: [{ type: 'header', key: 'next-router-prefetch' }],
    },
  ],
};
