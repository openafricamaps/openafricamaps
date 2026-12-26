import { defineConfig, devices } from '@playwright/test';

const SITE = process.env.E2E_SITE ?? 'http://localhost:5190';

/** Runs against a started service, in the browser already on the machine. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 40_000,
  expect: { timeout: 10_000 },
  workers: 3,
  fullyParallel: true,
  reporter: 'line',
  use: {
    baseURL: SITE,
    channel: process.env.E2E_BROWSER ?? (process.platform === 'win32' ? 'msedge' : 'chrome'),
    locale: 'fr-FR',
    timezoneId: 'Africa/Bamako',
    colorScheme: 'light',
    geolocation: { latitude: 12.6392, longitude: -8.0028 },
    permissions: ['geolocation', 'clipboard-read', 'clipboard-write'],
    screenshot: 'only-on-failure',
    // Routes set by a test must see every request.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'ordinateur', testIgnore: /telephone|admin|reglages/, use: { viewport: { width: 1360, height: 850 } } },
    { name: 'telephone', testMatch: /telephone/, use: devices['Pixel 7'] },
    // Keys and settings change the service for everyone: last, and one at a time.
    { name: 'administration', testMatch: /admin|reglages/, dependencies: ['ordinateur', 'telephone'], workers: 1, use: { viewport: { width: 1360, height: 850 } } },
  ],
  webServer: { command: 'pnpm dev', url: SITE, reuseExistingServer: true },
});
