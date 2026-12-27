import { defineConfig, devices } from '@playwright/test';

/**
 * Deux parcours sur l'application entière : Laravel, sa file, Reverb, PostGIS
 * et OpenAfricaMaps. Un service déjà lancé est repris tel quel ; la file, elle,
 * est toujours lancée ici, une de plus ne gêne pas.
 */
const server = (command, url) => ({ command, url, reuseExistingServer: true, timeout: 60_000 });

export default defineConfig({
    testDir: 'e2e',
    workers: 1,
    timeout: 120_000,
    expect: { timeout: 20_000 },
    reporter: [['list']],
    outputDir: 'e2e/results',
    use: {
        ...devices['Desktop Chrome'],
        baseURL: process.env.E2E_URL ?? 'http://localhost:4400',
        // Le Chrome de la machine ; en CI, celui de Playwright.
        channel: process.env.CI ? undefined : 'chrome',
        locale: 'fr-FR',
        timezoneId: 'Africa/Bamako',
        trace: 'retain-on-failure',
        launchOptions: {
            // Aucun son, et WebGL même sans carte graphique.
            args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        },
    },
    webServer: process.env.E2E_URL
        ? undefined
        : [
              server('php artisan serve --port=4400', 'http://127.0.0.1:4400/up'),
              server('php artisan reverb:start --port=4401', 'http://127.0.0.1:4401/up'),
              // La file ne dit rien en démarrant : « echo » le dit pour elle.
              { command: 'echo prete && php artisan queue:work --sleep=1', wait: { stdout: /prete/ } },
          ],
});
