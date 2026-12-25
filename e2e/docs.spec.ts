import { expect, test } from '@playwright/test';

test('documentation : chercher un service, changer de langage, garder ce choix', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/docs');
  await expect(page.getByRole('main').getByRole('link', { name: /API$/ })).toHaveCount(15);

  // Typed at once, before the page is ready: the letters must not be lost.
  await page.getByRole('searchbox').fill('livreurs');
  await page.getByRole('navigation', { name: 'Documentation' }).getByRole('link', { name: 'Partager les arrêts entre plusieurs livreurs' }).click();
  await expect(page).toHaveURL(/route-optimization#fleet$/);
  const fleet = page.locator('#fleet');
  await expect(fleet.getByRole('heading', { level: 2 })).toBeInViewport();
  await expect(fleet.getByRole('tabpanel')).toContainText('oam.optimizeFleet({');

  await fleet.getByRole('tab', { name: 'JavaScript' }).press('ArrowRight');
  await expect(fleet.getByRole('tab', { name: 'Flutter' })).toBeFocused();
  await expect(fleet.getByRole('tabpanel')).toContainText('FleetVehicle(');
  await fleet.getByRole('button', { name: 'Copier' }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('oam.optimizeFleet(');

  await page.goto('/docs/time-zone');
  await expect(page.getByRole('tabpanel')).toContainText('const GeoPoint');
  expect(errors).toEqual([]);
});

test('documentation : une demande essayée depuis la page répond', async ({ page, request }) => {
  await page.goto('/docs/geofencing');
  await expect(page.locator('#geofence')).toContainText('"inside"');
  await page.goto('/docs/geocoding');
  const address = await page.locator('#geocode').getByRole('link', { name: 'Essayer sur le service' }).getAttribute('href');
  expect((await request.get(address!)).ok()).toBe(true);
});
