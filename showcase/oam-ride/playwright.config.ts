import { defineConfig, devices } from '@playwright/test';
import { MUTE_ARGS } from './e2e/silence.js';

/**
 * Deux parcours sur les vrais services : l'API, sa base, OpenAfricaMaps, la
 * console construite et l'application construite pour le web.
 *
 * Un serveur déjà lancé est repris tel quel. `pnpm simulate` doit être arrêté :
 * ses chauffeurs prendraient la course du test.
 */
const server = (command: string, url: string) => ({
  command,
  url,
  reuseExistingServer: true,
  timeout: 60_000,
});

export default defineConfig({
  testDir: 'e2e',
  // Une seule base, et un seul chauffeur de démonstration.
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  outputDir: 'e2e/results',
  use: {
    ...devices['Desktop Chrome'],
    // Le Chrome de la machine ; en CI, celui de Playwright.
    channel: process.env.CI ? undefined : 'chrome',
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    launchOptions: {
      // La carte demande WebGL, même sans carte graphique.
      args: [...MUTE_ARGS, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: [
    server('pnpm -C api start', 'http://localhost:4200/health'),
    server('pnpm -C console start', 'http://localhost:4201/connexion'),
    server('pnpm -C mobile serve:web', 'http://localhost:4202'),
  ],
});
