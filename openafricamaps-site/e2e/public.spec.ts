import { expect, test } from '@playwright/test';
import { open, pick, shot, tapMap } from './helpers';

test('explorer : recherche, fiche et lieux ouverts', async ({ page }) => {
  const errors = await open(page, '/explorer');
  await page.getByRole('combobox', { name: 'Rechercher' }).fill('pharmacie hamdallaye');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /« pharmacie hamdallaye »/ })).toBeVisible();
  await shot(page, 'explorer-resultats');
  await page.locator('.list .found').first().click();
  await expect(page.getByRole('button', { name: 'Y aller' })).toBeVisible();
  await expect(page.getByText('Code Plus')).toBeVisible();
  await shot(page, 'explorer-lieu');
  await page.getByRole('button', { name: 'Retour' }).click();
  await page.getByRole('button', { name: 'Stations-service' }).click();
  await expect(page.getByRole('heading', { name: 'Stations-service' })).toBeVisible();
  expect(await page.locator('.list .found').count()).toBeGreaterThan(5);
  await page.getByRole('button', { name: 'Afficher la suite' }).click();
  await expect.poll(() => page.locator('.list .found').count()).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

test('explorer : toucher la carte donne une adresse, puis un favori', async ({ page }) => {
  const errors = await open(page, '/explorer');
  await tapMap(page);
  await expect(page.getByText('Territoire', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Garder' }).click();
  await expect(page.getByRole('button', { name: 'Favori' })).toBeVisible();
  await shot(page, 'explorer-point');
  await page.getByRole('button', { name: 'Retour' }).click();
  // The service may have places of its own below.
  await expect(page.locator('.list .found', { hasText: 'Favori' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('explorer : temps pour y aller depuis ma position', async ({ page }) => {
  await open(page, '/explorer');
  await page.getByRole('button', { name: 'Ma position' }).click();
  await pick(page, 'Rechercher', 'Hamdallaye');
  await expect(page.getByText(/depuis votre position \(moto/)).toBeVisible();
});

test('explorer : code Plus et coordonnées', async ({ page }) => {
  await open(page, '/explorer');
  await pick(page, 'Rechercher', '7C4HJXQW+MV');
  await expect(page.getByText(/Bolibana/).first()).toBeVisible();
  await page.goto('/fr/carte/explorer');
  await pick(page, 'Rechercher', '12.6392, -8.0028');
  await expect(page.getByText('À côté de BNDA', { exact: false }).first()).toBeVisible();
});

test('trajet : calcul, étape, sur le chemin et lien', async ({ page }) => {
  const errors = await open(page, '/trajet');
  await pick(page, 'Départ', 'Hamdallaye');
  await pick(page, 'Arrivée', 'Missira');
  await expect(page.getByRole('button', { name: 'Démarrer' })).toBeVisible();
  // The Bamako neighbourhoods, not their homonyms 300 km away.
  await expect(page.locator('.option').first()).toContainText(/ min\b/);
  await expect(page.getByText(/Arrivée \d\d:\d\d/)).toBeVisible();
  await page.getByText('Étapes du trajet').click();
  expect(await page.locator('.steps li').count()).toBeGreaterThan(3);
  await shot(page, 'trajet');
  await page.getByRole('button', { name: 'Stations-service' }).click();
  await expect(page.getByText("Touchez un lieu pour l'ajouter au trajet.")).toBeVisible();
  await page.locator('.list .found').first().click();
  await expect(page.getByRole('combobox', { name: 'Étape 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Démarrer' })).toBeVisible();
  // Only the modes with an engine of their own are offered.
  await expect(page.getByRole('button', { name: 'Camion' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Voiture' }).click();
  await expect(page.getByRole('button', { name: 'Démarrer' })).toBeVisible();
  await page.getByRole('button', { name: 'Lien' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('/carte/trajet#par=');
  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.getByRole('button', { name: 'Démarrer' })).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('navigation : simulation, mauvaise route et arrivée', async ({ page }) => {
  // The simulated drive alone lasts about 25 seconds.
  test.setTimeout(90_000);
  const errors = await open(page, '/trajet#par=12.6392,-8.0028;12.65,-7.99&mode=motorcycle');
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await page.getByRole('button', { name: 'Simuler le trajet' }).click();
  await expect(page.locator('.guide-turn')).toBeVisible();
  await page.getByRole('button', { name: '×4' }).click();
  await page.waitForTimeout(2500);
  await shot(page, 'navigation');
  await page.getByRole('button', { name: 'Se tromper de route' }).click();
  await expect(page.getByText(/un nouveau a été calculé/)).toBeVisible();
  await expect(page.getByText(/un nouveau a été calculé/)).toBeHidden({ timeout: 15_000 });
  await page.getByRole('button', { name: '×10' }).click();
  await expect(page.getByRole('heading', { name: 'Vous êtes arrivé' })).toBeVisible({ timeout: 60_000 });
  expect(errors).toEqual([]);
});

test('navigation : position réelle du téléphone', async ({ page, context }) => {
  await open(page, '/trajet#par=12.6392,-8.0028;12.65,-7.99&mode=driving');
  await page.getByRole('button', { name: 'Démarrer' }).click();
  await page.getByRole('button', { name: 'Partir de ma position' }).click();
  await expect(page.locator('.guide-turn')).toBeVisible();
  const before = await page.locator('.guide').innerText();
  await context.setGeolocation({ latitude: 12.6409, longitude: -8.00259 });
  await expect.poll(() => page.locator('.guide').innerText()).not.toBe(before);
});

test('tournée : meilleur ordre, tableau et trajet', async ({ page }) => {
  const errors = await open(page, '/tournee');
  for (const place of ['Hamdallaye', 'Missira', 'Badalabougou', 'Lafiabougou']) await pick(page, 'Ajouter un arrêt', place);
  await page.getByRole('button', { name: 'Trouver le meilleur ordre' }).click();
  await expect(page.getByRole('heading', { name: 'Ordre conseillé' })).toBeVisible();
  await page.getByRole('button', { name: 'Afficher' }).click();
  await expect(page.locator('.table tbody tr')).toHaveCount(4);
  await shot(page, 'tournee');
  await page.getByRole('button', { name: 'Ouvrir en trajet' }).click();
  await expect(page.getByRole('combobox')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Démarrer' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('tournée : fichier de positions ou d\'adresses', async ({ page }) => {
  await open(page, '/tournee');
  const file = page.locator('input[type=file]');
  await file.setInputFiles({ name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('nom;lat;lng\nDépôt;12,6392;-8,0028\nClient;12.65;-7.99\n') });
  await expect(page.getByText('Dépôt')).toBeVisible();
  await expect(page.locator('.stop')).toHaveCount(2);
  await file.setInputFiles({ name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('Missira Bamako\nHamdallaye Bamako\n') });
  await expect(page.locator('.stop')).toHaveCount(4);
});

test('zones : temps de trajet, cercle et dessin', async ({ page }) => {
  const errors = await open(page, '/zones');
  await page.getByRole('button', { name: 'Prendre le centre de la carte' }).click();
  await expect(page.getByRole('heading', { name: /lieux? dans la zone/ })).toBeVisible();
  await shot(page, 'zones');
  await page.getByRole('button', { name: 'Cercle' }).click();
  await expect(page.getByText('Rayon : 1 km')).toBeVisible();
  await expect(page.getByRole('heading', { name: /lieux? dans la zone/ })).toBeVisible();
  await page.getByRole('button', { name: 'Dessin' }).click();
  await tapMap(page, 0.3, 0.3);
  await tapMap(page, 0.7, 0.3);
  await tapMap(page, 0.5, 0.7);
  await expect(page.getByRole('heading', { name: /lieux? dans la zone/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('territoire : région, cercle, quartier et limites', async ({ page }) => {
  const errors = await open(page, '/territoire');
  await page.getByLabel('Région, cercle ou commune').fill('Kati');
  await expect(page.locator('.list .found').first()).toContainText('Cercle');
  await page.getByLabel('Région, cercle ou commune').fill('');
  await page.getByRole('button', { name: /^Bamako/ }).click();
  await expect(page.getByText('Mali', { exact: true })).toBeVisible();
  await page.getByLabel('Nom du lieu').fill('Total');
  await page.getByLabel('Catégorie de lieu').selectOption('station-service');
  await expect(page.locator('.list').last().locator('.found').first()).toContainText(/total/i);
  await page.getByRole('button', { name: 'Quartier', exact: true }).click();
  await page.getByLabel('Filtrer par nom').fill('Bolibana');
  await page.getByText('Dessiner les limites').click();
  await expect(page.locator('.list').first().locator('.found')).toHaveCount(1);
  await shot(page, 'territoire');
  await page.locator('.list .found').first().click();
  await expect(page.getByRole('heading', { name: 'Lieux' })).toBeVisible();
  await expect(page.locator('.list .found').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('outils : adresses en lot dans les deux sens', async ({ page }) => {
  const errors = await open(page, '/outils/adresses');
  await page.getByRole('textbox').fill('Hamdallaye, Bamako\nKoulikoro\nzzzqqq introuvable');
  await page.getByRole('button', { name: /Chercher/ }).click();
  await expect(page.getByRole('heading', { name: '2 sur 3 trouvées' })).toBeVisible();
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV', exact: true }).click();
  expect((await saved).suggestedFilename()).toBe('adresses.csv');
  await page.getByRole('button', { name: 'Position → adresse' }).click();
  await page.getByRole('textbox').fill('12.6392, -8.0028\n48.85, 2.35');
  await page.getByRole('button', { name: /Chercher/ }).click();
  await expect(page.getByText('À côté de BNDA', { exact: false })).toBeVisible();
  await expect(page.getByText('Hors des pays installés')).toBeVisible();
  expect(errors).toEqual([]);
});

test('outils : trace GPS et GPX', async ({ page }) => {
  const errors = await open(page, '/outils/trace');
  await page.getByRole('button', { name: 'Préremplir' }).click();
  await expect(page.getByRole('heading', { name: 'Parcours corrigé' })).toBeVisible();
  await shot(page, 'trace');
  const gpx = '<gpx><trk><trkseg><trkpt lat="12.6392" lon="-8.0026"/><trkpt lat="12.6405" lon="-8.0026"/><trkpt lat="12.6420" lon="-8.0025"/></trkseg></trk></gpx>';
  await page.locator('input[type=file]').setInputFiles({ name: 't.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) });
  await expect(page.getByText('sur 3')).toBeVisible();
  expect(errors).toEqual([]);
});

test('outils : image, développeurs et état', async ({ page }) => {
  const errors = await open(page, '/outils/image');
  for (const kind of ['PNG', 'WebP', 'SVG']) {
    await page.getByRole('button', { name: kind, exact: true }).click();
    await expect(page.getByAltText("Aperçu de l'image de carte")).toBeVisible();
  }
  await shot(page, 'image');
  await page.goto('/fr/carte/outils/developpeurs');
  for (const [kit, count] of [['Google Maps', 9], ['Mapbox', 6]] as const) {
    await page.getByRole('button', { name: kit, exact: true }).click();
    const list = page.getByRole('combobox', { name: 'Fonction' });
    await expect(list.locator('option')).toHaveCount(count);
    for (const name of await list.locator('option').allInnerTexts()) {
      await list.selectOption(name);
      await expect(page.locator('pre')).not.toBeEmpty();
      await expect(page.locator('.notice-bad')).toHaveCount(0);
    }
  }
  await page.getByLabel("Champ d'adresse du SDK").pressSequentially('Missira');
  await page.locator('ul[role=listbox] li').first().click();
  await page.goto('/fr/carte/outils/etat');
  await expect(page.getByText('Base de données')).toBeVisible();
  await page.getByRole('button', { name: 'Afficher' }).click();
  await expect(page.locator('pre')).toContainText('oam_http_requests_total');
  await shot(page, 'etat');
  expect(errors).toEqual([]);
});

test('hors ligne : télécharger, couper le service, chercher', async ({ page, context }) => {
  const errors = await open(page, '/hors-ligne');
  await page.getByRole('button', { name: 'Télécharger' }).click();
  await expect(page.getByText('À jour')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Utiliser' }).click();
  await expect(page.getByText(/^Hors ligne : .*Bamako/)).toBeVisible();
  // From here nothing may reach the service.
  await context.route(/:3015\/|:3005\//, (route) => route.abort());
  await page.getByRole('link', { name: 'Explorer' }).click();
  await page.getByRole('button', { name: 'Pharmacies' }).click();
  await expect(page.locator('.list .found').first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Rechercher' }).fill('hamdal');
  await expect(page.getByRole('option').first()).toContainText('Hamdal');
  await page.getByRole('option').first().click();
  await expect(page.getByText('Position', { exact: true })).toBeVisible();
  await shot(page, 'hors-ligne');
  await page.getByRole('link', { name: 'Trajet' }).click();
  await expect(page.getByText('Les trajets ont besoin du service', { exact: false })).toBeVisible();
  expect(errors.filter((text) => !text.includes('ERR_FAILED'))).toEqual([]);
});

test('préremplir : tournée, trajet et adresses en un clic', async ({ page }) => {
  const errors = await open(page, '/tournee');
  await page.getByRole('button', { name: 'Préremplir' }).click();
  await expect(page.locator('.stop')).toHaveCount(5);
  await page.getByRole('button', { name: 'Trouver le meilleur ordre' }).click();
  await expect(page.getByRole('heading', { name: 'Ordre conseillé' })).toBeVisible();
  await page.goto('/fr/carte/trajet');
  await page.getByRole('button', { name: 'Préremplir' }).click();
  await expect(page.getByRole('button', { name: 'Démarrer' })).toBeVisible();
  await page.goto('/fr/carte/outils/adresses');
  await page.getByRole('button', { name: 'Préremplir' }).click();
  await page.getByRole('button', { name: /Chercher/ }).click();
  await expect(page.getByRole('heading', { name: '6 lignes trouvées' })).toBeVisible();
  await shot(page, 'preremplir-adresses');
  await page.getByRole('button', { name: 'Position → adresse' }).click();
  await page.getByRole('button', { name: 'Préremplir' }).click();
  await page.getByRole('button', { name: /Chercher/ }).click();
  await expect(page.getByRole('heading', { name: '4 lignes trouvées' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('options : éviter, partir plus tard, ouvert, ici, tous les pays, image du trajet', async ({ page }) => {
  const errors = await open(page, '/trajet');
  await page.getByRole('button', { name: 'Préremplir' }).click();
  await page.getByText('Options').click();
  await page.getByRole('group', { name: 'Éviter' }).getByRole('button').first().click();
  await page.getByLabel('Partir à').fill('2027-01-04T08:00');
  await expect(page.getByText(/Arrivée 08:\d\d/)).toBeVisible();
  await page.getByRole('button', { name: 'Pharmacies' }).click();
  await page.getByText('Ouvert maintenant').click();
  await expect(page.getByText(/Touchez un lieu|Rien à moins/)).toBeVisible();
  // By the menu: the trip is forgotten when the page is loaded again.
  await page.locator('.rail').getByRole('link', { name: 'Outils' }).click();
  await page.getByRole('link', { name: 'Image de carte' }).click();
  await page.getByText('Dessiner mon trajet').click();
  await expect.poll(async () => page.getByAltText("Aperçu de l'image de carte").count()).toBe(1);
  await shot(page, 'image-trajet');
  await page.goto('/fr/carte/reglages');
  await page.getByLabel('Pays').selectOption({ label: 'Tous les pays installés' });
  await page.goto('/fr/carte/explorer');
  await page.getByRole('button', { name: 'Ouvert maintenant' }).click();
  await expect(page.locator('.list .found').first()).toBeVisible();
  await page.getByRole('button', { name: 'Chercher ici' }).click();
  await expect(page.locator('.list .found').first()).toBeVisible();
  await pick(page, 'Rechercher', 'Hamdallaye');
  await expect(page.getByRole('button', { name: 'Y aller' })).toBeVisible();
  await page.goto('/fr/carte/outils/developpeurs');
  await expect(page.getByText(/tuiles, du zoom/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("un écran qui ne se charge pas ne vide pas l'application", async ({ page, context }) => {
  // The scripts have no readable name: the one of this screen is known by its text.
  await context.route('**/_next/static/chunks/**', async (route) => {
    const response = await route.fetch();
    if ((await response.text()).includes('Région, cercle ou commune')) await route.abort();
    else await route.fulfill({ response });
  });
  await open(page, '/explorer');
  await page.getByRole('link', { name: 'Territoire' }).click();
  await expect(page.getByRole('button', { name: 'Recharger la page' })).toBeVisible();
  await page.getByRole('link', { name: 'Trajet' }).click();
  await expect(page.getByRole('combobox', { name: 'Départ' })).toBeVisible();
});

test('service arrêté : un message clair', async ({ page, context }) => {
  await context.route(/:3015\/|:3005\//, (route) => route.abort());
  await open(page, '/territoire');
  await expect(page.locator('.notice-bad')).toBeVisible();
  await shot(page, 'service-arrete');
});
