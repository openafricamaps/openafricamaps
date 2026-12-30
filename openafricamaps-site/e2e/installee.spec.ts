import { expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

test.use({ serviceWorkers: 'allow' });

const WORDS = {
  '/carte': { page: 'Offline', get: 'Download', done: 'Up to date', use: 'Use', flag: /^Offline: .*Bamako/, explore: 'Explore' },
  '/fr/carte': { page: 'Hors ligne', get: 'Télécharger', done: 'À jour', use: 'Utiliser', flag: /^Hors ligne : .*Bamako/, explore: 'Explorer' },
};
type App = keyof typeof WORDS;
const APPS = Object.keys(WORDS) as App[];

const download = async (page: Page, app: App) => {
  await open(page, '/hors-ligne', app);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const { get, done } = WORDS[app];
  await expect(page.getByRole('button', { name: get }).or(page.getByText(done)).first()).toBeVisible();
  if (await page.getByText(done).count() === 0) await page.getByRole('button', { name: get }).click();
  await expect(page.getByText(done)).toBeVisible({ timeout: 30_000 });
};

const useWithoutConnection = async (page: Page, app: App) => {
  const { page: title, use, flag, explore } = WORDS[app];
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.getByRole('button', { name: use, exact: true }).click();
  await expect(page.getByText(flag)).toBeVisible();
  await page.getByRole('link', { name: explore }).click();
  await page.getByRole('button', { name: 'Pharmacies' }).click();
  await expect(page.locator('.list .found').first()).toBeVisible();
};

test.beforeEach(async ({ request }) => {
  const built = !(await (await request.get('/carte')).text()).includes('hmr-client');
  test.skip(!built, 'Seulement après `pnpm build` et `pnpm start`.');
});

for (const app of APPS) test(`version construite, ${app} : tout marche sans aucune connexion`, async ({ page, context }) => {
  await download(page, app);
  await context.setOffline(true);
  await page.reload();
  await useWithoutConnection(page, app);
});

test('version construite : les deux langues restent disponibles sans connexion', async ({ page, context }) => {
  test.slow();
  for (const app of APPS) {
    await download(page, app);
    // The worker has saved the application once its page is in the cache.
    await expect.poll(() => page.evaluate(async (path) => !!(await caches.match(path, { ignoreVary: true })), app)).toBe(true);
  }
  await context.setOffline(true);
  for (const app of APPS) {
    await page.goto(`${app}/hors-ligne`);
    await expect(page.getByRole('heading', { name: WORDS[app].page })).toBeVisible();
  }
});

for (const app of APPS) test(`version construite, ${app} : un écran jamais ouvert s'ouvre sans connexion`, async ({ page, context }) => {
  await open(page, '', app);
  await expect.poll(() => page.evaluate(async (path) => !!(await caches.match(path, { ignoreVary: true })), app), { timeout: 25_000 }).toBe(true);
  await context.setOffline(true);
  const title = page.getByRole('heading', { level: 1 });
  const trip = app === '/carte' ? 'Route' : 'Trajet';
  await page.goto(`${app}/trajet`);
  await expect(title).toHaveText(trip);
  await page.locator('.rail').getByRole('link', { name: WORDS[app].page }).click();
  await expect(title).toHaveText(WORDS[app].page);
  await page.reload();
  await expect(title).toHaveText(WORDS[app].page);
  await page.goBack();
  await expect(title).toHaveText(trip);
  // An address shared before each screen had its page.
  await page.goto(`${app}#/zones`);
  await expect(title).toHaveText('Zones');
  await expect(page).toHaveURL(new RegExp(`${app}/zones$`));
});
