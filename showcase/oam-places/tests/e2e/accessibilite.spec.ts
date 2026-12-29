import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, mapReady, rows, signIn, test } from './helpers';

async function audit(page: Page) {
  // Un texte en plein fondu n'a pas encore son contraste.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    // Le canevas de la carte est dessiné par MapLibre ; la liste en donne le contenu.
    .exclude('.maplibregl-map')
    .analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
}

/** Le choix de la personne, tel que le menu du compte l'enregistre. */
const choose = (page: Page, theme: 'light' | 'dark') =>
  page.context().addCookies([{ name: 'theme', value: theme, url: test.info().project.use.baseURL! }]);

test('le guide s’ouvre en clair, même sur un appareil réglé en sombre', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await choose(page, 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('le menu du compte change l’apparence, mène à la connexion et déconnecte', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  await page.getByRole('button', { name: 'Compte et apparence' }).click();
  await audit(page);
  await page.getByRole('menuitemradio', { name: 'Sombre' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Compte et apparence' }).click();
  await page.getByRole('menuitemradio', { name: 'Claire' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');

  await page.reload();
  await page.getByRole('button', { name: 'Compte et apparence' }).click();
  await page.getByRole('menuitem', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/connexion/);

  await signIn(page, 'awa');
  await page.goto('/');
  await page.getByRole('button', { name: /^Compte de Awa/ }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await expect(page.getByRole('button', { name: 'Compte et apparence' })).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  test.describe(`thème ${theme === 'light' ? 'clair' : 'sombre'}`, () => {

    test('pages publiques', async ({ page }) => {
      await choose(page, theme);
      for (const path of ['/', '/quartiers', '/a-propos', '/connexion', '/inscription']) {
        await page.goto(path);
        await audit(page);
      }
      await page.goto('/carte?rubrique=pharmacies');
      await mapReady(page);
      await rows(page).first().getByRole('button').first().click();
      await audit(page);
      await page.goto((await rows(page).first().getByRole('link', { name: 'Ouvrir la fiche' }).getAttribute('href'))!);
      await mapReady(page);
      await audit(page);
    });

    test('un bouton se lit aussi sous la souris', async ({ page }) => {
      await choose(page, theme);
      await page.goto('/connexion');
      await page.getByRole('main').getByRole('button', { name: 'Se connecter' }).hover();
      await page.waitForTimeout(400);
      await audit(page);
    });

    test('contribuer et administrer', async ({ page }) => {
      await signIn(page, 'administration');
      await choose(page, theme);
      await page.goto('/ajouter');
      await mapReady(page);
      await page.getByRole('switch', { name: 'Je connais les horaires' }).click();
      await audit(page);
      for (const path of ['/mes-contributions', '/admin', '/admin/moderation', '/admin/lieux', '/admin/utilisateurs', '/admin/journal']) {
        await page.goto(path);
        await audit(page);
      }
      await page.goto('/admin/moderation?genre=corrections');
      await page.getByRole('table').getByRole('link').first().click();
      await mapReady(page);
      await audit(page);
    });
  });
}
