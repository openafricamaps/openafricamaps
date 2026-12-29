import { expect, results, rows, service, test } from './helpers';

test.use({ allowErrors: [/503|ERR_|Failed to load|Failed to fetch|NetworkError/] });

test.afterEach(async ({ context }) => {
  await context.setOffline(false);
  await service.restore();
});

test('OpenAfricaMaps en panne : le guide dit ce qu’il sait et repart', async ({ page }) => {
  await page.goto('/carte?rubrique=pharmacies');
  const href = (await rows(page).nth(20).getByRole('link', { name: 'Ouvrir la fiche', includeHidden: true }).getAttribute('href'))!;

  await service.cut();
  // Le sommaire vient de la base : il reste entier.
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Pharmacies/ }).first()).toContainText(/\d/);
  await expect(page.getByRole('navigation', { name: 'Quartiers de Bamako sur la carte' }).getByRole('link').first()).toBeVisible();

  await page.goto('/carte');
  await expect(results(page).getByText('Le service de cartes ne répond pas')).toBeVisible();
  await expect(rows(page).first()).toBeVisible();

  await page.goto(href);
  await expect(page.getByRole('heading', { name: 'Le service de cartes ne répond pas' })).toBeVisible();

  await service.restore();
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByRole('heading', { name: 'Trouver l’endroit' })).toBeVisible();
});

test('hors ligne : la liste reste, un bandeau prévient', async ({ page, context }) => {
  await page.goto('/carte?rubrique=restaurants');
  await expect(rows(page).first()).toBeVisible();
  const count = await rows(page).count();
  await context.setOffline(true);
  await expect(page.getByText(/hors ligne|Pas de réseau|connexion/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Pharmacies' }).click();
  await expect(results(page).getByRole('alert')).toBeVisible();
  await expect(rows(page)).toHaveCount(count);
  await context.setOffline(false);
  await results(page).getByRole('button', { name: 'Réessayer' }).click();
  await expect(rows(page).first()).toContainText('Pharmacie');
});
