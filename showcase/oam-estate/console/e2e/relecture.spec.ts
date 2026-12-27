import { expect, test, type Page } from '@playwright/test';

const API = 'http://127.0.0.1:4510/v1';

async function enter(page: Page, phone: string) {
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.goto('/');
  await page.getByLabel('Votre numéro de téléphone').fill(phone);
  await page.getByRole('button', { name: 'Recevoir un code' }).click();
  await page.getByLabel(/Le code envoyé/).fill(await page.locator('form strong').innerText());
  await page.getByRole('button', { name: 'Entrer' }).click();
  // Entrée ou refus : le test suivant ne part pas avant la réponse.
  await expect(page.locator('#contenu, form [role=alert]:not(:empty)').first()).toBeVisible();
}
const publicly = async (number: string) => ((await (await fetch(`${API}/listings?number=${number}`)).json()) as { total: number }).total;
const plate = async (page: Page) => (await page.locator('article header').getByText(/^N° \d+$/).innerText()).slice(3);

test('relire la file, publier, refuser, puis tout retrouver dans le journal', async ({ page }) => {
  await enter(page, '+22300000090');
  await expect(page).toHaveURL(/\/relecture\/.+/);
  await expect(page.getByText('4 annonces attendent')).toBeVisible();

  // La première annonce est trop belle : la console le dit.
  await expect(page.getByText(/au moins deux fois sous l’habitude du quartier/)).toBeVisible();
  // La carte s'est vraiment dessinée.
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByText('La carte d’OpenAfricaMaps ne répond pas')).toHaveCount(0);

  const refused = await plate(page);
  await page.getByRole('button', { name: 'Refuser…' }).click();
  await page.getByRole('button', { name: 'Refuser l’annonce' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('au moins 10 lettres');
  await page.getByRole('button', { name: /Le prix et la surface/ }).click();
  await page.getByRole('button', { name: 'Refuser l’annonce' }).click();
  await expect(page.getByText(`Annonce ${refused} refusée`)).toBeVisible();
  await expect(page.getByText('3 annonces attendent')).toBeVisible();

  // Le dossier suivant est déjà là, et porte le numéro de téléphone oublié dans le texte.
  await expect(page.getByText('Un numéro de téléphone est écrit dans le texte.')).toBeVisible();
  const published = await plate(page);
  expect(published).not.toBe(refused);
  expect(await publicly(published)).toBe(0);
  await page.getByRole('button', { name: 'Publier' }).click();
  await expect(page.getByText(`Annonce ${published} en ligne`)).toBeVisible();
  await expect(page.getByText('2 annonces attendent')).toBeVisible();
  expect(await publicly(published)).toBe(1);
  expect(await publicly(refused)).toBe(0);

  // Au clavier : J passe au suivant, K revient.
  const before = await plate(page);
  await page.keyboard.press('j');
  await expect(page.locator('article header').getByText(`N° ${before}`)).toHaveCount(0);
  await page.keyboard.press('k');
  await expect(page.locator('article header').getByText(`N° ${before}`)).toBeVisible();

  await page.getByRole('link', { name: 'Journal' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: `a publié annonce ${published}` })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: `a refusé annonce ${refused}` })).toContainText('Le prix et la surface');
});

test('un signalement garde l’annonce ou la retire', async ({ page }) => {
  await enter(page, '+22300000090');
  await page.getByRole('link', { name: /Signalements/ }).click();
  const rows = page.locator('main li');
  await expect(rows).toHaveCount(2);
  await rows.first().getByRole('button', { name: 'Garder l’annonce' }).click();
  await expect(rows).toHaveCount(1);

  const number = (await rows.first().locator('.plate').innerText()).trim();
  expect(await publicly(number)).toBe(1);
  await rows.first().getByRole('button', { name: 'Retirer…' }).click();
  await page.getByRole('button', { name: /Le prix demandé au téléphone/ }).click();
  await page.getByRole('button', { name: 'Retirer l’annonce' }).click();
  await expect(page.getByText('Aucun signalement ouvert')).toBeVisible();
  expect(await publicly(number)).toBe(0);
});

test('l’administration suspend un compte, et la relecture ne touche pas à l’équipe', async ({ page }) => {
  await enter(page, '+22300000099');
  await page.goto('/membres?q=sigui');
  await page.getByRole('button', { name: 'Suspendre…' }).click();
  await page.getByRole('button', { name: 'Fausses annonces répétées.' }).click();
  await page.getByRole('button', { name: 'Suspendre le compte' }).click();
  await expect(page.getByText('Compte suspendu')).toBeVisible();
  await expect(page.getByText('Aucune annonce en ligne')).toBeVisible();
  await page.getByRole('button', { name: 'Rétablir' }).click();
  await expect(page.getByText('Compte suspendu')).toHaveCount(0);

  await page.getByRole('button', { name: 'Administration' }).click();
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/connexion/);
  await page.goto('/membres');
  await expect(page).toHaveURL(/connexion/);

  await enter(page, '+22300000090');
  await expect(page).toHaveURL(/relecture/);
  await page.goto('/membres?q=administration');
  await expect(page.getByRole('main').getByText('+223 00 00 00 99')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: 'Suspendre…' })).toHaveCount(0);
});

test('une personne hors de l’équipe reste dehors', async ({ page }) => {
  await enter(page, '+22300000010');
  await expect(page.locator('form').getByRole('alert')).toContainText('ne fait pas partie de l’équipe');
  expect((await page.context().cookies()).length).toBe(0);
});

test('rien ne déborde sur un téléphone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await enter(page, '+22300000099');
  await expect(page).toHaveURL(/relecture/);
  for (const path of ['/relecture', '/signalements', '/annonces', '/membres', '/chiffres', '/journal']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    await expect(page.getByRole('navigation', { name: 'Pages', exact: true }).locator('[aria-current=page]')).toBeInViewport();
  }
});
