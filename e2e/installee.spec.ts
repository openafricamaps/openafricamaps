import { expect, test } from '@playwright/test';
import { open } from './helpers';

test.use({ serviceWorkers: 'allow' });

test('version construite : tout marche sans aucune connexion', async ({ page, context, request }) => {
  const built = !(await (await request.get('/carte')).text()).includes('hmr-client');
  test.skip(!built, 'Seulement après `pnpm build` et `pnpm start`.');
  await open(page, '/hors-ligne');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole('button', { name: 'Télécharger' }).click();
  await expect(page.getByText('À jour')).toBeVisible({ timeout: 30_000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hors ligne' })).toBeVisible();
  await page.getByRole('button', { name: 'Utiliser' }).click();
  await expect(page.getByText(/^Hors ligne : .*Bamako/)).toBeVisible();
  await page.getByRole('link', { name: 'Explorer' }).click();
  await page.getByRole('button', { name: 'Pharmacies' }).click();
  await expect(page.locator('.list .found').first()).toBeVisible();
});
