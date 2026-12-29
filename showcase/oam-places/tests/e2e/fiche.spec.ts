import { expect, mapPixels, mapReady, rows, test } from './helpers';

test('la fiche dit où c’est, et comment y aller à moto', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/carte?rubrique=pharmacies');
  const link = rows(page).first().getByRole('link', { name: 'Ouvrir la fiche', includeHidden: true });
  const href = (await link.getAttribute('href'))!;
  await page.goto(href);
  await mapReady(page);

  await page.getByRole('button', { name: /Copier le Plus Code/ }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^[2-9CFGHJMPQRVWX]{8}\+[2-9CFGHJMPQRVWX]{2,3}$/);

  // Les points de la carte ont le même bleu que le trajet : on compte la différence.
  const before = await mapPixels(page, [45, 92, 180]);
  await page.getByRole('combobox', { name: 'Point de départ' }).fill('Badalabougou');
  await page.getByRole('option', { name: /Badalabougou/ }).first().click();
  const route = page.locator('#itineraire');
  await expect(route.getByText(/^\d+ min/)).toBeVisible();
  await expect(route).toContainText('À moto, depuis Badalabougou');
  // La ligne du trajet, dans son bleu, traverse la carte.
  await expect.poll(() => mapPixels(page, [45, 92, 180])).toBeGreaterThan(before + 800);
  await route.getByRole('radio', { name: 'En voiture' }).click();
  await expect(route).toContainText('En voiture, depuis Badalabougou');

  await page.getByRole('button', { name: 'Partager' }).click();
  await page.getByRole('menuitem', { name: 'Copier le lien' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(href);
});

test('la carte se cadre sur un trajet demandé avant qu’elle soit prête', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 12.5746, longitude: -7.9694 });
  await page.goto('/carte?rubrique=pharmacies');
  const href = (await rows(page).first().getByRole('link', { name: 'Ouvrir la fiche', includeHidden: true }).getAttribute('href'))!;

  // Sur une ligne lente, le style de la carte arrive après le trajet.
  let release = () => {};
  const tripShown = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/maps\/styles\//, async (route) => {
    await tripShown;
    await route.continue();
  });
  const zooms: number[] = [];
  page.on('request', (request) => {
    const zoom = /\/tiles\/basemap\/(\d+)\//.exec(request.url())?.[1];
    if (zoom) zooms.push(Number(zoom));
  });
  await page.goto(href);
  await page.getByRole('button', { name: 'Depuis ma position' }).click();
  await expect(page.locator('#itineraire').getByText(/^\d+ min/)).toBeVisible();
  release();
  await mapReady(page);
  // La fiche s'ouvre au niveau de la rue ; huit kilomètres demandent de prendre du recul.
  await expect.poll(() => Math.min(...zooms), { timeout: 15_000 }).toBeLessThan(14);
});

test('la fiche se présente aux moteurs de recherche', async ({ page, request }) => {
  await page.goto('/carte?rubrique=pharmacies');
  const href = (await rows(page).first().getByRole('link', { name: 'Ouvrir la fiche', includeHidden: true }).getAttribute('href'))!;
  await page.goto(href);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(data).toMatchObject({ '@type': 'Pharmacy', address: { addressRegion: 'Bamako' } });
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`${href}$`));
  const image = await request.get((await page.locator('meta[property="og:image"]').getAttribute('content'))!);
  expect(image.headers()['content-type']).toBe('image/png');
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /admin');
  expect(await (await request.get('/sitemap.xml')).text()).toContain('/carte?rubrique=pharmacies');
});

test.describe('lieu inconnu', () => {
  test.use({ allowErrors: [/404/] });
  test('répond 404 avec une sortie', async ({ page }) => {
    const answer = await page.goto('/lieu/n999999999999');
    expect(answer?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Rien à cette adresse' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ouvrir la carte' })).toBeVisible();
  });
});

test('pose les en-têtes de sécurité', async ({ request }) => {
  const headers = (await request.get('/')).headers();
  expect(headers['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-powered-by']).toBeUndefined();
});
