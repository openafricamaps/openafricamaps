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

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`thème ${colorScheme === 'light' ? 'clair' : 'sombre'}`, () => {
    test.use({ colorScheme });

    test('pages publiques', async ({ page }) => {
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

    test('contribuer et administrer', async ({ page }) => {
      await signIn(page, 'administration');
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
