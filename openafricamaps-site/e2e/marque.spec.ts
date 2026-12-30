import { expect, test } from '@playwright/test';

test('marque : on y va depuis l’accueil, on copie une couleur, on télécharge un logo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/fr');
  await page.getByRole('contentinfo').getByRole('link', { name: 'La marque' }).click();
  await expect(page).toHaveURL(/\/fr\/brand$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Un point, dans le contour d’un quartier.');

  // The page answers to clicks a moment after it shows.
  await expect(async () => {
    await page.getByRole('button', { name: 'Copier #C4502A' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Copié' })).toHaveCount(1, { timeout: 800 });
  }).toPass();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('#C4502A');

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Télécharger Horizontal, SVG', exact: true }).click()]);
  expect(file.suggestedFilename()).toBe('openafricamaps-horizontal-clair.svg');
  expect(errors).toEqual([]);
});

test('marque : changer de langue garde la page, et le menu ramène à l’accueil', async ({ page }) => {
  await page.goto('/fr/brand');
  await expect(async () => {
    await page.getByRole('button', { name: /Français/ }).click();
    await expect(page.getByRole('menuitem', { name: 'English' })).toBeVisible({ timeout: 800 });
  }).toPass();
  await page.getByRole('menuitem', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/brand$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A point, in the outline of a neighborhood.');
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Features' }).click();
  await expect(page).toHaveURL(/\/#power$/);
});
