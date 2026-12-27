import { NextResponse, type NextRequest } from 'next/server';
import { SESSION } from './server/session';

/** Sans session, la connexion. Et sur chaque page, une politique de contenu au nonce neuf. */
export function proxy(request: NextRequest) {
  if (!request.cookies.has(SESSION) && request.nextUrl.pathname !== '/connexion') {
    return NextResponse.redirect(new URL('/connexion', request.url));
  }
  const nonce = btoa(crypto.randomUUID());
  const policy = contentPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', policy);
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'same-origin');
  response.headers.set('permissions-policy', 'geolocation=(), camera=(), microphone=()');
  return response;
}

function contentPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV === 'development';
  const origin = (url?: string) => (url ? new URL(url).origin : '');
  const maps = origin(process.env.OAM_PUBLIC_URL);
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // La carte écrit ses styles dans la page.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${maps} ${origin(process.env.API_PUBLIC_URL)}`,
    `font-src 'self'`,
    `worker-src 'self' blob:`,
    `connect-src 'self' ${maps}${dev ? ' ws:' : ''}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
}

export const config = { matcher: ['/((?!_next/static|_next/image|icon.svg).*)'] };
