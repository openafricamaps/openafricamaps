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

  await page.getByRole('combobox', { name: 'Point de départ' }).fill('Badalabougou');
  await page.getByRole('option', { name: /Badalabougou/ }).first().click();
  const route = page.locator('#itineraire');
  await expect(route.getByText(/^\d+ min/)).toBeVisible();
  await expect(route).toContainText('À moto, depuis Badalabougou');
  // La ligne du trajet, dans son bleu, traverse la carte.
  await expect.poll(() => mapPixels(page, [45, 92, 180])).toBeGreaterThan(800);
  await route.getByRole('radio', { name: 'En voiture' }).click();
  await expect(route).toContainText('En voiture, depuis Badalabougou');

  await page.getByRole('button', { name: 'Partager' }).click();
  await page.getByRole('menuitem', { name: 'Copier le lien' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(href);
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
