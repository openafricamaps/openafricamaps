import { expect, test } from '@playwright/test';
import { open, pick, shot, tapMap } from './helpers';

test('téléphone : carte, recherche et trajet', async ({ page }) => {
  const errors = await open(page, '/explorer');
  await tapMap(page, 0.5, 0.25);
  await expect(page.getByRole('button', { name: 'Y aller' })).toBeVisible();
  await shot(page, 'tel-point');
  await page.getByRole('button', { name: 'Y aller' }).click();
  await pick(page, 'Départ', 'Missira');
  await expect(page.getByRole('button', { name: 'Démarrer' })).toBeVisible();
  await shot(page, 'tel-trajet');
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await page.getByRole('button', { name: 'Simuler le trajet' }).click();
  await expect(page.locator('.guide-turn')).toBeVisible();
  await shot(page, 'tel-navigation');
  expect(errors).toEqual([]);
});

test('téléphone : cinq entrées, le reste dans Plus', async ({ page }) => {
  await open(page, '/explorer');
  await expect(page.locator('.rail a:visible')).toHaveCount(5);
  await page.getByRole('button', { name: 'Pharmacies' }).click();
  await expect(page.locator('.list .found').first()).toBeInViewport();
  await shot(page, 'tel-resultats');
  await page.getByRole('link', { name: 'Plus' }).click();
  await page.getByRole('main').getByText('Territoire', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mali' })).toBeVisible();
});

test('téléphone : chaque écran tient dans la largeur', async ({ page }) => {
  for (const path of ['/explorer', '/trajet', '/tournee', '/zones', '/territoire', '/plus', '/outils', '/outils/adresses', '/outils/trace', '/outils/image', '/outils/developpeurs', '/outils/etat', '/hors-ligne', '/admin', '/reglages']) {
    await page.goto(`/carte#${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await shot(page, `tel${path.replaceAll('/', '-')}`);
    const overflow = await page.evaluate(() => {
      const panel = document.querySelector('.panel') ?? document.body;
      return Math.max(document.documentElement.scrollWidth - innerWidth, panel.scrollWidth - panel.clientWidth);
    });
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
