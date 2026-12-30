import { expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

const APPS = [
  { app: '/carte', trip: 'Route', offline: 'Offline', map: 'The map', none: 'Page not found' },
  { app: '/fr/carte', trip: 'Trajet', offline: 'Hors ligne', map: 'La carte', none: 'Page introuvable' },
];
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const menu = (page: Page, name: string) => page.locator('.rail').getByRole('link', { name, exact: true });
/** Marks the map, to tell later whether it is still the same one. */
const markMap = (page: Page) => page.locator('.map canvas').first().evaluate((map) => { map.setAttribute('data-same', ''); });
const sameMap = (page: Page) => expect(page.locator('.map canvas').first()).toHaveAttribute('data-same', '');

for (const { app, trip, offline, map, none } of APPS) {
  test(`${app} : chaque écran a son adresse et son titre, et la carte reste en place`, async ({ page }) => {
    const errors = await open(page, '/trajet', app);
    await expect(title(page)).toHaveText(trip);
    await expect(page).toHaveTitle(`${trip} | OpenAfricaMaps`);
    await markMap(page);
    const pages: string[] = [];
    page.on('request', (request) => { if (request.resourceType() === 'document' || request.url().includes('_rsc')) pages.push(request.url()); });

    await menu(page, offline).click();
    await expect(page).toHaveURL(new RegExp(`${app}/hors-ligne$`));
    await expect(title(page)).toHaveText(offline);
    await expect(page).toHaveTitle(`${offline} | OpenAfricaMaps`);
    // Clicking again adds nothing to the history.
    await menu(page, offline).click();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${app}/trajet$`));
    await expect(title(page)).toHaveText(trip);
    await expect(page).toHaveTitle(`${trip} | OpenAfricaMaps`);
    await page.goForward();
    await expect(title(page)).toHaveText(offline);
    await sameMap(page);
    expect(pages).toEqual([]);

    await page.reload();
    await expect(title(page)).toHaveText(offline);
    // The entry before belongs to the page loaded first.
    await page.goBack();
    await expect(title(page)).toHaveText(trip);
    await page.goto(app);
    await expect(page).toHaveTitle(`${map} | OpenAfricaMaps`);
    expect(errors).toEqual([]);
  });

  test(`${app} : les anciennes adresses ouvrent le bon écran`, async ({ page }) => {
    await page.goto(`${app}#/trajet`);
    await expect(title(page)).toHaveText(trip);
    await expect(page).toHaveURL(new RegExp(`${app}/trajet$`));

    await page.goto(`${app}#/trajet?par=12.6392,-8.0028;12.65,-7.99&mode=driving`);
    await expect(page.locator('.panel input[value], .panel input').first()).not.toHaveValue('');
    await expect(page).toHaveURL(new RegExp(`${app}/trajet$`));

    await page.goto(`${app}#/explorer/point/12.6392,-8.0028`);
    await expect(page).toHaveURL(new RegExp(`${app}/explorer/point#12.6392,-8.0028$`));
    await expect(title(page)).toBeVisible();

    // Typed in a page already open.
    await markMap(page);
    await page.evaluate(() => { location.hash = '#/hors-ligne'; });
    await expect(title(page)).toHaveText(offline);
    await expect(page).toHaveURL(new RegExp(`${app}/hors-ligne$`));
    await sameMap(page);
  });

  test(`${app} : un lien s'ouvre aussi dans un nouvel onglet`, async ({ page, context }) => {
    await open(page, '/explorer', app);
    const [other] = await Promise.all([context.waitForEvent('page'), menu(page, trip).click({ modifiers: ['ControlOrMeta'] })]);
    await expect(title(other)).toHaveText(trip);
    await expect(page).toHaveURL(new RegExp(`${app}/explorer$`));
  });

  test(`${app} : une adresse inconnue répond 404`, async ({ page, request }) => {
    for (const path of ['/nimporte', '/trajet/nimporte', '/outils/nimporte', '/admin/nimporte']) {
      expect((await request.get(`${app}${path}`)).status(), path).toBe(404);
    }
    expect((await request.get(`${app}/explorer/lieu/n12`)).status()).toBe(200);
    await page.goto(`${app}/outils/nimporte`);
    await expect(title(page)).toHaveText(none);
  });
}

test('deux points de suite, puis retour au premier', async ({ page }) => {
  await open(page, '/explorer/point#12.6392,-8.0028');
  await page.evaluate(() => { location.hash = '#12.65,-7.99'; });
  await expect(page.getByText(/12[.,]65/).first()).toBeVisible();
  await page.goBack();
  await expect(page.getByText(/12[.,]6392/).first()).toBeVisible();
});

test('les positions ne sont jamais envoyées au serveur du site', async ({ page, baseURL }) => {
  const sent: string[] = [];
  page.on('request', (request) => { if (request.url().startsWith(baseURL!)) sent.push(request.url() + (request.headers().referer ?? '')); });
  await open(page, '/trajet#par=12.6392,-8.0028;12.65,-7.99&mode=driving');
  await page.goto('/fr/carte/explorer/point#12.6392,-8.0028');
  await page.reload();
  await expect(title(page)).toBeVisible();
  expect(sent.filter((address) => address.includes('12.6'))).toEqual([]);
});
