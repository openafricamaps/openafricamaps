import type { NextConfig } from 'next';

/** The documentation was in French at `/docs` before English became the first language. */
const MOVED = ['demarrer', 'cles-erreurs-limites', 'hors-ligne', 'migrer'];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The browser talks to the service directly, so its address is in the pages.
  env: { NEXT_PUBLIC_OAM_URL: (process.env.OAM_URL ?? 'http://localhost:3005').replace(/\/+$/, '') },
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
