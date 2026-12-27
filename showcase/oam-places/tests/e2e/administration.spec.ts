import { expect, signIn, test } from './helpers';

test('refuser demande un motif, que la personne lit ensuite', async ({ page }) => {
  await signIn(page, 'moderation');
  await page.goto('/admin/moderation?genre=ajouts');
  await page.getByRole('link', { name: 'Maquis Chez Tanti' }).click();
  await page.getByRole('button', { name: 'Refuser' }).click();
  await expect(page.getByText(/Expliquez le refus/)).toBeVisible();
  await page.getByRole('button', { name: 'Ce lieu est déjà dans le guide.' }).click();
  await page.getByRole('button', { name: 'Refuser' }).click();
  await expect(page.getByText('Contribution refusée')).toBeVisible();

  await signIn(page, 'awa');
  await page.goto('/mes-contributions');
  const row = page.getByRole('listitem').filter({ hasText: 'Maquis Chez Tanti' });
  await expect(row).toContainText('Refusée');
  await expect(row).toContainText('Ce lieu est déjà dans le guide.');
});

test('retirer un lieu signalé, puis le remettre', async ({ page }) => {
  await signIn(page, 'moderation');
  await page.goto('/admin/moderation?genre=signalements');
  const link = page.getByRole('table').getByRole('link').first();
  const name = (await link.innerText()).trim();
  await link.click();
  await page.getByRole('button', { name: 'Retirer le lieu du guide' }).click();
  await expect(page.getByText('Lieu retiré du guide')).toBeVisible();

  await page.goto('/admin/lieux?etat=retires');
  await page.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { name: 'Ce lieu n’est plus dans le guide' })).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: `Remettre ${name}` }).click();
  await expect(page.getByText('Lieu remis dans le guide')).toBeVisible();
});

test('changer un rôle laisse une trace au journal', async ({ page }) => {
  await signIn(page, 'administration');
  await page.goto('/admin/utilisateurs');
  await page.getByLabel('Rôle de Moussa Keïta').selectOption('moderator');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Changer le rôle' }).click();
  await expect(page.getByLabel('Rôle de Moussa Keïta')).toHaveValue('moderator');
  await page.goto('/admin/journal');
  await expect(page.getByRole('row').nth(1)).toContainText('Ibrahim Coulibaly a changé le rôle de Moussa Keïta');
});

test('les statistiques viennent de la base', async ({ page }) => {
  await signIn(page, 'administration');
  await page.goto('/admin');
  await expect(page.getByRole('term').filter({ hasText: 'Reçues' })).toBeVisible();
  await page.getByText('Voir les chiffres').click();
  await expect(page.getByRole('table').first().getByRole('row')).toHaveCount(13);
  await page.getByRole('link', { name: '30 jours' }).click();
  await expect(page).toHaveURL(/periode=30/);
});

test.describe('sans le droit', () => {
  test.use({ allowErrors: [/404/] });
  test('l’administration n’existe pas pour un membre', async ({ page }) => {
    await page.goto('/admin/moderation');
    await expect(page).toHaveURL(/\/connexion/);
    await signIn(page, 'awa');
    for (const path of ['/admin', '/admin/moderation', '/admin/lieux', '/admin/utilisateurs', '/admin/journal']) {
      expect((await page.goto(path))?.status()).toBe(404);
    }
    await signIn(page, 'moderation');
    expect((await page.goto('/admin/utilisateurs'))?.status()).toBe(404);
    expect((await page.goto('/admin/journal'))?.status()).toBe(404);
  });
});
