import { expect, type Page } from '@playwright/test';
import { open, serve, test } from './helpers';

const menu = (page: Page) => page.getByRole('navigation', { name: 'Navigation principale' });

test('une fonction éteinte disparaît, puis revient', async ({ page }) => {
  await serve(page, { features: { routing: false, navigation: false, routeOptimization: false, isochrone: false, offlineMaps: false } });
  const errors = await open(page, '/explorer');
  for (const name of ['Hors ligne', 'Trajet', 'Tournée']) await expect(menu(page).getByRole('link', { name, exact: true })).toBeHidden();
  await expect(menu(page).getByRole('link', { name: 'Zones' })).toBeVisible();

  await page.goto('/fr/carte/trajet');
  await expect(page.getByText('Cette fonction est éteinte sur ce service.')).toBeVisible();
  await page.goto('/fr/carte/zones');
  await expect(page.getByRole('button', { name: 'Cercle' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Temps de trajet' })).toHaveCount(0);

  await page.unroute('**/v1/capabilities');
  await serve(page, { features: { routing: true, navigation: true, routeOptimization: true, isochrone: true, offlineMaps: true } });
  await page.reload();
  for (const name of ['Hors ligne', 'Trajet', 'Tournée']) await expect(menu(page).getByRole('link', { name, exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('un seul moyen de transport : il n’y a rien à choisir', async ({ page }) => {
  await serve(page, { modes: ['driving'] });
  const errors = await open(page, '/trajet');
  await expect(page.getByRole('heading', { name: 'Trajet' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Moyen de transport' })).toHaveCount(0);
  expect(errors).toEqual([]);
});
