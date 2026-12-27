import { defineConfig, devices } from '@playwright/test';

// Un autre port donne un autre site et une autre base : deux groupes de
// parcours peuvent tourner en même temps.
const PORT = Number(process.env.E2E_PORT ?? 4110);
const CI = !!process.env.CI;

/**
 * Les parcours tournent sur le site construit (`pnpm build`), avec sa propre
 * base et le vrai serveur OpenAfricaMaps, joint à travers un relais que les
 * tests peuvent couper.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // `chrome` ou `msedge` : le navigateur installé, sans télécharger celui de Playwright.
    channel: process.env.E2E_BROWSER || undefined,
    locale: 'fr-FR',
    timezoneId: 'Africa/Bamako',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'ordinateur', testIgnore: /mobile/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'telephone', testMatch: /mobile/, use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
  ],
  webServer: {
    command: 'node tests/e2e/serve.mjs',
    url: `http://localhost:${PORT}/api/health`,
    timeout: 120_000,
    reuseExistingServer: false,
    stdout: 'pipe',
    env: { E2E_PORT: String(PORT) },
  },
});
