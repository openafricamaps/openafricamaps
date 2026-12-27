import type { Session } from '@contract';
import { NextResponse, type NextRequest } from 'next/server';
import { ACCESS, REFRESH, sessionCookies } from './server/session';

/**
 * Deux tâches avant chaque page : renouveler le jeton court, et poser la
 * politique de sécurité du contenu avec un nonce neuf.
 */
export async function proxy(request: NextRequest) {
  const open = ['/connexion', '/inscription'].includes(request.nextUrl.pathname);
  let renewed: Session | null = null;

  if (!request.cookies.has(ACCESS)) {
    const refreshToken = request.cookies.get(REFRESH)?.value;
    renewed = refreshToken ? await renew(refreshToken) : null;
    if (!renewed && !open) {
      if (request.nextUrl.pathname.startsWith('/api/')) return new NextResponse(null, { status: 401 });
      const login = new URL('/connexion', request.url);
      if (refreshToken) login.searchParams.set('raison', 'expiree');
      return NextResponse.redirect(login);
    }
  }

  const nonce = btoa(crypto.randomUUID());
  const policy = contentPolicy(nonce);
  // La page de cette même requête doit déjà lire les nouveaux cookies.
  const cookies = renewed ? sessionCookies(renewed, process.env.COOKIE_SECURE !== 'false') : [];
  for (const { name, value } of cookies) request.cookies.set(name, value);
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);

  const response = NextResponse.next({ request: { headers } });
  for (const cookie of cookies) response.cookies.set(cookie);
  response.headers.set('content-security-policy', policy);
  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'same-origin');
  response.headers.set('permissions-policy', 'geolocation=(), camera=(), microphone=()');
  return response;
}

async function renew(refreshToken: string): Promise<Session | null> {
  try {
    const response = await fetch(`${process.env.API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? ((await response.json()) as Session) : null;
  } catch {
    return null;
  }
}

function contentPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV === 'development';
  const api = origin(process.env.API_PUBLIC_URL);
  const oam = origin(process.env.OAM_PUBLIC_URL);
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // MapLibre et Recharts écrivent des styles dans la page.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${oam} ${api}`,
    `font-src 'self'`,
    `worker-src 'self' blob:`,
    `connect-src 'self' ${api} ${api.replace(/^http/, 'ws')} ${oam}${dev ? ' ws:' : ''}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
}

function origin(url: string | undefined): string {
  return url ? new URL(url).origin : '';
}

export const config = {
  // Les préchargements passent aussi par ici : sans jeton neuf, ils garderaient
  // en mémoire un retour à la connexion.
  matcher: ['/((?!_next/static|_next/image|icon.svg|motifs/).*)'],
};
