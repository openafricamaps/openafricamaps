import { expect, mapReady, rows, signIn, test, toast } from './helpers';

test('créer un compte, ajouter un lieu, le suivre, le retirer', async ({ page }) => {
  await page.goto('/ajouter');
  await expect(page).toHaveURL(/\/connexion\?retour=%2Fajouter/);
  await page.getByRole('link', { name: 'En créer un' }).click();
  await page.getByLabel('Nom').fill('Kadiatou');
  await page.getByLabel('Adresse e-mail').fill(`kadiatou-${Date.now()}@exemple.test`);
  await page.getByLabel('Mot de passe', { exact: true }).fill('court');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '10 caractères au moins' })).toBeVisible();
  await page.getByLabel('Mot de passe', { exact: true }).fill('un-mot-de-passe-solide');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page).toHaveURL('/ajouter');

  await page.getByRole('button', { name: 'Envoyer le lieu' }).click();
  await expect(page.getByText('Placez le lieu sur la carte.')).toBeVisible();
  await mapReady(page);
  await page.getByRole('button', { name: 'Placer au centre' }).click();
  await expect(page.getByText(/[2-9CFGHJMPQRVWX]{4}\+[2-9CFGHJMPQRVWX]{2}/)).toBeVisible();
  await page.getByLabel('Nom').fill('Tapisserie Kadi');
  await page.getByLabel('Catégorie').selectOption({ label: 'Boutique' });
  await page.getByRole('switch', { name: 'Je connais les horaires' }).click();
  await page.getByRole('switch', { name: 'dimanche' }).click();
  await page.getByRole('button', { name: 'Envoyer le lieu' }).click();
  const confirm = page.getByRole('button', { name: 'Non, c’est un autre lieu' });
  const thanks = page.getByRole('heading', { name: 'Merci, c’est envoyé' });
  await expect(confirm.or(thanks)).toBeVisible();
  if (await confirm.isVisible()) await confirm.click();
  await expect(thanks).toBeVisible();

  await page.getByRole('link', { name: 'Suivre mes contributions' }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Tapisserie Kadi' });
  await expect(row).toContainText('En attente');
  await row.getByRole('button', { name: /Retirer/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Retirer l’envoi' }).click();
  await expect(row).toContainText('Retirée');
});

test('corriger une fiche, la faire accepter, la voir changer', async ({ page }) => {
  await signIn(page, 'awa');
  await page.goto('/carte?rubrique=hotels');
  const row = rows(page).nth(1);
  const name = (await row.locator('[data-slot=item-title] > span:first-child').first().innerText()).trim();
  const href = (await row.getByRole('link', { name: 'Ouvrir la fiche', includeHidden: true }).getAttribute('href'))!;
  await page.goto(href);
  await page.getByRole('link', { name: 'Corriger', exact: true }).click();
  await expect(page.getByText('Rien n’a changé pour l’instant.')).toBeVisible();
  await page.getByLabel('Repère').fill('après le rond-point, porte verte');
  await expect(page.getByText('Change : repère')).toBeVisible();
  await page.getByLabel('Un mot pour l’équipe').fill('J’y passe chaque jour.');
  await page.getByRole('button', { name: 'Envoyer la correction' }).click();
  await expect(page.getByRole('heading', { name: 'Merci, c’est envoyé' })).toBeVisible();

  await signIn(page, 'moderation');
  await page.goto('/admin/moderation?genre=corrections');
  await page.getByRole('link', { name, exact: true }).click();
  const comparison = page.getByRole('region', { name: 'Avant et après' });
  await expect(comparison.getByRole('row').nth(1)).toContainText('après le rond-point, porte verte');
  await expect(page.getByText('J’y passe chaque jour.')).toBeVisible();
  await page.getByRole('button', { name: 'Appliquer la correction' }).click();
  await expect(toast(page, 'Contribution acceptée')).toBeVisible();

  await page.goto(href);
  await expect(page.getByText('après le rond-point, porte verte')).toBeVisible();
  await expect(page.getByText(/corrigée par une personne du quartier/)).toBeVisible();
});

test('signaler demande un motif', async ({ page }) => {
  await signIn(page, 'awa');
  await page.goto('/carte?rubrique=commerces');
  const href = (await rows(page).nth(8).getByRole('link', { name: 'Ouvrir la fiche', includeHidden: true }).getAttribute('href'))!;
  await page.goto(href);
  await page.getByRole('button', { name: 'Signaler une erreur' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Envoyer' }).click();
  await expect(dialog.getByText('Choisissez un motif')).toBeVisible();
  await dialog.getByRole('radio', { name: 'Il est mal placé sur la carte' }).check();
  await dialog.getByRole('button', { name: 'Envoyer' }).click();
  await expect(toast(page, 'Signalement envoyé')).toBeVisible();
});
