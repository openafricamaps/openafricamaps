import { defineConfig, devices } from '@playwright/test';

/**
 * Les parcours, sur les vrais services : le serveur construit, une base à part
 * remplie à neuf (`oam_estate_e2e`), la console construite et OpenAfricaMaps.
 *
 *   (cd server && ./gradlew installDist) && pnpm build && pnpm test:e2e
 */
const API = 'http://127.0.0.1:4510';
const WEB = 'http://127.0.0.1:4511';
const database = process.env.E2E_DATABASE_URL ?? 'jdbc:postgresql://127.0.0.1:5545/oam_estate_e2e';
const java = 'java -Xmx300m -cp "build/install/oam-estate-server/lib/*" org.openafricamaps.estate.MainKt';

export default defineConfig({
  testDir: 'e2e',
  // Une seule base, donc une décision à la fois.
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: 'e2e/results',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: WEB,
    // Le Chrome de la machine ; en CI, celui de Playwright.
    channel: process.env.CI ? undefined : 'chrome',
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    // Aucun son, et une carte sans carte graphique.
    launchOptions: { args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: [
    {
      command: `${java} demo --fresh && ${java}`,
      cwd: '../server',
      url: `${API}/health`,
      timeout: 90_000,
      env: { DATABASE_URL: database, PORT: '4510', FILES_DIR: 'build/e2e-files', SMS_MODE: 'screen' },
    },
    { command: 'pnpm exec next start -p 4511', url: `${WEB}/connexion`, timeout: 60_000, env: { API_URL: API, API_PUBLIC_URL: API, COOKIE_SECURE: 'false' } },
  ],
});
