import { expect, type Page } from '@playwright/test';
import { open, pick, shot, tapMap, test } from './helpers';

/** Where the map opens: a tap in its middle falls on this place. */
const CENTER = { latitude: 12.6392, longitude: -8.0028 };
const place = (id: string, name: string, location: typeof CENTER, tags: Record<string, string>) => ({
  id: `custom:${id}`, name, location, address: null, category: null, contact: { phone: null, website: null }, openingHours: null, isOpenNow: null,
  geo: { country: { code: 'ML', name: 'Mali' }, area: null, locality: null }, osm: null, tags, updatedAt: '2026-12-25T00:00:00Z',
});
const DEPOT = place('d', 'Dépôt Essai', CENTER, { 'marker:color': 'bleu', 'marker:icon': 'depot', 'marker:group': 'Dépôts' });
const RELAY = place('r', 'Relais Essai', { latitude: 12.6452, longitude: -8.0128 }, { 'marker:color': 'inconnue' });

async function withPlaces(page: Page): Promise<void> {
  const answer = (data: unknown, meta = {}) => ({ json: { data, meta, attribution: [], requestId: 'essai' }, headers: { 'access-control-allow-origin': '*' } });
  await page.route(/\/v1\/places\?.*source=custom/, (route) => route.fulfill(answer([DEPOT, RELAY], { count: 2, limit: 100, nextCursor: null })));
  await page.route(/\/v1\/places\/custom/, (route) => route.fulfill(answer(DEPOT)));
}

/** White dots inside the mark in the middle of the map: its icon. Without one, the disc is plain. */
async function whiteInMark(page: Page): Promise<number> {
  const box = (await page.locator('.map').boundingBox())!;
  await page.waitForTimeout(1500);
  const clip = { x: box.x + box.width / 2 - 8, y: box.y + box.height / 2 - 8, width: 16, height: 16 };
  const picture = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data: dots } = context.getImageData(0, 0, image.width, image.height);
    return dots.reduce((sum, value, i) => sum + Number(i % 4 === 0 && value > 180), 0);
  }, picture);
}

test('repères : un favori se nomme, se colore, se range, reste, puis se retire', async ({ page }) => {
  const errors = await open(page, '/explorer');
  await tapMap(page);
  await page.getByRole('button', { name: 'Garder' }).click();
  await page.getByRole('button', { name: 'Modifier le favori' }).click();
  const form = page.getByRole('dialog', { name: 'Modifier le favori' });
  await form.getByLabel('Nom', { exact: true }).fill('Client Awa');
  await form.getByLabel('Groupe').fill('Clients');
  await form.getByRole('radio', { name: 'Violet' }).check();
  await form.getByRole('radio', { name: 'Client' }).check();
  await shot(page, 'reperes-favori');
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Client Awa' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Client Awa' })).toBeVisible();

  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page.locator('.found', { hasText: 'Client Awa' })).toContainText('Clients');
  // The mark itself answers a tap.
  await tapMap(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Client Awa' })).toBeVisible();
  await page.getByRole('button', { name: 'Modifier le favori' }).click();
  await page.getByRole('button', { name: 'Retirer' }).click();
  await expect(page.getByRole('button', { name: 'Garder' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('repères : un ancien favori, sans couleur, reste lisible', async ({ page }) => {
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), ['oam.favorites', JSON.stringify([{ name: 'Vieux favori', location: CENTER }])]);
  const errors = await open(page, '/explorer');
  await expect(page.locator('.found', { hasText: 'Vieux favori' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('repères : les lieux ajoutés sont sur la carte de tous, par groupe', async ({ page }) => {
  await withPlaces(page);
  const errors = await open(page, '/explorer');
  await expect(page.locator('.found', { hasText: 'Dépôt Essai' })).toContainText('Dépôts');
  expect(await whiteInMark(page)).toBeGreaterThan(20);
  await page.getByRole('button', { name: 'Fond et repères' }).click();
  await shot(page, 'reperes-menu');
  await page.getByRole('switch', { name: 'Dépôts' }).uncheck();
  await tapMap(page);
  await expect(page).toHaveURL(/explorer\/point#/);
  await page.getByRole('switch', { name: 'Dépôts' }).check();
  await tapMap(page);
  await expect(page).toHaveURL(/explorer\/lieu\/custom/);
  await expect(page.getByRole('heading', { level: 1, name: 'Dépôt Essai' })).toBeVisible();
  await expect(page.getByText('marker:')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('repères : dans un trajet, toucher un dépôt le choisit au lieu de quitter la page', async ({ page }) => {
  await withPlaces(page);
  await open(page, '/zones');
  await tapMap(page);
  await expect(page).toHaveURL(/carte\/zones$/);
});

test('partager : le lien ouvre la carte sur le point, même loin', async ({ page, context }) => {
  await open(page, '/explorer/point#14.4974,-4.1984');
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await page.getByRole('button', { name: 'Partager' }).click();
  await expect(page.getByText('Lien copié')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/carte\/explorer\/point#14\.4974,-4\.1984$/);
  const other = await context.newPage();
  await other.goto(link);
  await expect(other.getByRole('heading', { level: 1, name: 'Point choisi' })).toBeVisible();
  await expect(other.locator('.pin')).toBeInViewport();
});

test('repères : un lieu trouvé se garde sous son nom', async ({ page }) => {
  await open(page, '/explorer');
  await pick(page, 'Rechercher', 'Badalabougou');
  await page.getByRole('button', { name: 'Garder' }).click();
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page.locator('.found', { hasText: 'Badalabougou' }).first()).toBeVisible();
});
