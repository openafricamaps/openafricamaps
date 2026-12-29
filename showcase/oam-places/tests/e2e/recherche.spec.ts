import { expect, mapReady, results, rows, test, toast } from './helpers';

test('de l’accueil à une fiche, au clavier', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Bamako, ?quartier par quartier/);
  const box = page.getByRole('combobox', { name: 'Chercher un lieu' });
  await box.fill('pharmacie');
  await expect(page.getByRole('option', { name: /Pharmacies/ })).toBeVisible();
  await box.press('ArrowDown');
  await box.press('Enter');
  await expect(page).toHaveURL(/\/carte\?rubrique=pharmacies/);

  await expect(rows(page).first()).toBeVisible();
  await rows(page).first().getByRole('button').first().press('Enter');
  await results(page).getByRole('link', { name: 'Ouvrir la fiche' }).first().click();
  await expect(page).toHaveURL(/\/lieu\//);
  await expect(page.getByRole('heading', { name: 'Trouver l’endroit' })).toBeVisible();
});

test('la liste suit la carte, et la carte suit la liste', async ({ page }) => {
  await page.goto('/carte?rubrique=restaurants');
  await mapReady(page);
  const names = () => rows(page).locator('[data-slot=item-title] > span:first-child').allInnerTexts();
  const before = await names();
  expect(before.length).toBeGreaterThan(5);

  const map = page.getByRole('region', { name: /Carte des résultats/ }).or(page.locator('.maplibregl-canvas')).first();
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 260, box.y + box.height / 2 - 200, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Chercher dans cette zone' }).click();
  await expect(page.getByRole('button', { name: 'Chercher dans cette zone' })).toBeHidden();
  await expect.poll(names).not.toEqual(before);
  await expect(page).toHaveURL(/centre=/);

  const third = rows(page).nth(2);
  await third.getByRole('button').first().click();
  await expect(third.getByRole('button').first()).toHaveAttribute('aria-expanded', 'true');
});

test('filtre par rubrique, texte et ouverture, et dit ce qui manque', async ({ page }) => {
  await page.goto('/carte');
  await expect(rows(page).first()).toBeVisible();
  await page.getByRole('button', { name: 'Banques et transferts' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Banques et transferts');
  await expect(page).toHaveURL(/rubrique=banques/);
  await expect(rows(page).first()).toContainText('Banque');

  await page.getByRole('switch', { name: /Ouvert/ }).click();
  await expect(page).toHaveURL(/ouvert=1/);
  const empty = page.getByRole('button', { name: 'Voir aussi les horaires inconnus' });
  await expect(rows(page).first().or(empty)).toBeVisible();

  await page.goto('/carte?q=zzzzqqqq');
  await expect(page.getByText('Rien ici pour cette recherche.')).toBeVisible();
  await page.getByRole('button', { name: /Effacer la recherche/ }).click();
  await expect(rows(page).first()).toBeVisible();
});

test('cherche dans un quartier depuis l’index', async ({ page }) => {
  await page.goto('/quartiers');
  await page.getByLabel('Trouver un quartier').fill('bolib');
  await page.getByRole('link', { name: /^Bolibana/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Bolibana/);
  await expect(rows(page).first()).toContainText('Bolibana');
});

test.describe('autour de moi', () => {
  test('part de la position quand la personne l’accorde', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 12.6215, longitude: -7.9862 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Autour de moi' }).click();
    await expect(page).toHaveURL(/moi=12\.62/);
    await expect(rows(page).first()).toBeVisible();
  });

  test('explique que faire quand elle la refuse', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Autour de moi' }).click();
    await expect(toast(page, 'Position refusée')).toBeVisible();
    await expect(page).toHaveURL('/');
  });
});
