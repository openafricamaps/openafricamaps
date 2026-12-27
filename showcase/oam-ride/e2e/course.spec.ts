import type { Browser, Page } from '@playwright/test';
import type { Page as PageOf, Ride, RideSummary } from '../contract/index.js';
import { ADMIN, APP, call, clearRoad, CLIENT, DRIVER, expect, PASSWORD, signIn, spoken, test, watch } from './world.js';

/** Une fenêtre de téléphone, posée à un endroit de Bamako. */
async function phone(browser: Browser, number: string, position: string): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
  const page = await context.newPage();
  const errors = watch(page);
  await page.goto(`${APP}/?position=${position}`);
  // Avant tout geste : si la vraie voix est là, on s'arrête ici.
  expect(await spoken(page)).toEqual([]);
  await page.getByTestId('connexion').click();
  await page.getByTestId('telephone').fill(number);
  await page.getByTestId('mot-de-passe').fill(PASSWORD);
  await page.getByTestId('valider').click();
  await expect(page.getByTestId('telephone')).toHaveCount(0);
  return { page, errors };
}

test('une course complète, du client au chauffeur', async ({ browser }) => {
  // Le chauffeur roule vraiment les deux trajets, quatre fois plus vite.
  test.setTimeout(300_000);
  await clearRoad(await signIn(ADMIN));

  const [rider, taxi] = await Promise.all([
    phone(browser, CLIENT, '12.6596,-7.9893'),
    phone(browser, DRIVER, '12.6512,-7.9950'),
  ]);
  const client = rider.page;
  const driver = taxi.page;

  await driver.getByTestId('allumer').click();
  await expect(driver.getByText('Vous êtes libre')).toBeVisible();

  // Le prix avant la commande.
  await client.getByTestId('chercher').click();
  await client.getByTestId('recherche').fill('Grande Mosquée de Bamako');
  await client.getByTestId('resultat').first().click();
  await expect(client.getByText(/À payer en espèces, jamais plus de/)).toBeVisible();
  await client.getByTestId('commander').click();
  await expect(client.getByText(/On cherche votre/)).toBeVisible();

  // La demande, l'approche guidée, l'arrivée constatée par le GPS.
  await driver.getByTestId('accepter').click({ timeout: 40_000 });
  await expect(client.getByText('Bakary vient vous chercher')).toBeVisible();
  await expect(driver.getByText('Vous êtes devant le client')).toBeVisible({ timeout: 120_000 });
  await driver.getByTestId('etape').click();
  await expect(client.getByText('Bakary vous attend')).toBeVisible();

  // Le client à bord, le guidage jusqu'au bout, le prix à encaisser.
  await driver.getByTestId('etape').click();
  await expect(client.getByText(/En route vers/)).toBeVisible();
  await expect(driver.getByText('Vous êtes arrivé :')).toBeVisible({ timeout: 150_000 });
  await driver.getByTestId('etape').click();
  await driver.getByTestId('encaisser').click();

  // La voix : la demande, puis des consignes au « vous », puis l'arrivée.
  const said = await spoken(driver);
  expect(said[0]).toMatch(/^Nouvelle course\. \d+ francs\. Client à \d+ minutes, /);
  expect(said.join('\n')).toMatch(/Tournez|Serrez|Continuez|rond-point/);
  expect(said.at(-1)).toBe('Vous êtes arrivé.');

  // Le reçu et la note.
  await client.getByTestId('note-5').click();
  await client.getByTestId('noter').click();
  await expect(client.getByText('Merci.')).toBeVisible();
  await client.getByTestId('terminer').click();
  await expect(client.getByTestId('chercher')).toBeVisible();

  const token = await signIn(CLIENT);
  const last = (await call<PageOf<RideSummary>>('GET', '/rides', token)).items[0]!;
  const ride = await call<Ride>('GET', `/rides/${last.id}`, token);
  expect(ride).toMatchObject({ status: 'completed', rating: { stars: 5 } });
  expect(ride.price! % 50).toBe(0);
  expect(ride.price).toBeLessThanOrEqual(ride.ceiling);
  expect(ride.drivenMeters).toBeGreaterThan(ride.distanceMeters * 0.8);
  expect(ride.drivenMeters).toBeLessThan(ride.distanceMeters * 1.2);

  await driver.getByTestId('allumer').click();
  expect([...rider.errors, ...taxi.errors]).toEqual([]);
});
