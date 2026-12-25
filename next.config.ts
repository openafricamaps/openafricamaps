import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The browser talks to the service directly, so its address is in the pages.
  env: { NEXT_PUBLIC_OAM_URL: (process.env.OAM_URL ?? 'http://localhost:3005').replace(/\/+$/, '') },
};

export default nextConfig;
