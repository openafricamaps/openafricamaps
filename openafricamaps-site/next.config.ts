import type { NextConfig } from 'next';

/** The documentation was in French at `/docs` before English became the first language. */
const MOVED = ['demarrer', 'cles-erreurs-limites', 'hors-ligne', 'migrer'];

const OAM_URL = (process.env.OAM_URL ?? 'http://localhost:3005').replace(/\/+$/, '');

/**
 * What the pages may load, and where they may send data: this site and the
 * service, nothing else. Pages are built in advance, so scripts written in them
 * cannot carry a nonce: hence 'unsafe-inline'.
 */
function contentPolicy(): string {
  const dev = process.env.NODE_ENV === 'development';
  const service = new URL(OAM_URL).origin;
  return [
    `default-src 'self'`,
    // WebAssembly: the search of the offline map runs SQLite in the page.
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${service}`,
    `font-src 'self'`,
    `connect-src 'self' data: blob: ${service}${dev ? ' ws:' : ''}`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  // The browser talks to the service directly, so its address is in the pages.
  env: { NEXT_PUBLIC_OAM_URL: OAM_URL },
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: contentPolicy() },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=(), payment=()' },
      ],
    },
  ],
  redirects: async () => [
    ...MOVED.map((page) => ({ source: `/docs/${page}`, destination: `/fr/docs/${page}`, permanent: true })),
    // The page of the four other SDKs, before each one had its own.
    { source: '/docs/more-sdks', destination: '/docs/sdks', permanent: true },
    { source: '/fr/docs/autres-sdk', destination: '/fr/docs/sdks', permanent: true },
  ],
  // Each page of the documentation, as Markdown: /docs/geocoding.md
  rewrites: async () => ({
    beforeFiles: [
      { source: '/docs/:page([\\w-]+).md', destination: '/markdown/en/:page' },
      { source: '/fr/docs/:page([\\w-]+).md', destination: '/markdown/fr/:page' },
    ],
    afterFiles: [],
    fallback: [],
  }),
};

export default nextConfig;
