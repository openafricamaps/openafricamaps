import { expect, test } from '@playwright/test';
import { drive, lasts, park, position, send } from './device.js';

const PASSWORD = 'motdepasse2026';
const unique = () => Math.random().toString(36).slice(2, 8);

/** Une page dont toute erreur fait échouer le test. */
async function open(browser) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && /Content Security Policy|Alpine|Livewire/i.test(message.text()) && errors.push(message.text()));
    return { context, page, errors };
}

async function register(page, organization) {
    await page.goto('/inscription');
    await page.getByLabel('Nom de l’organisation').fill(organization);
    await page.getByLabel('Votre nom').fill('Awa Touré');
    await page.getByLabel('Adresse e-mail').fill(`${unique()}@example.org`);
    await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: /Créer/ }).click();
    await expect(page.getByRole('heading', { name: 'Véhicules', level: 1 })).toBeVisible();
}

/** Ajoute un véhicule et son boîtier, et rend le jeton montré à l'écran. */
async function equip(page, name, plate) {
    await page.goto('/vehicules');
    await page.getByRole('button', { name: 'Ajouter un véhicule' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Nom').fill(name);
    await form.getByLabel('Plaque').fill(plate);
    await form.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByRole('link', { name })).toBeVisible();
    await page.goto('/boitiers');
    await page.getByRole('button', { name: 'Installer un boîtier' }).click();
    const device = page.getByRole('dialog');
    await device.getByLabel('Véhicule').selectOption({ label: name });
    await device.getByLabel('Nom du boîtier').fill('Boîtier du test');
    await device.getByRole('button', { name: 'Créer le jeton' }).click();
    return device.getByLabel('Jeton').inputValue();
}

test('un véhicule roule, entre dans une zone, et son trajet se rejoue', async ({ browser, request }) => {
    const { page, errors } = await open(browser);
    const other = await open(browser);
    await register(page, `Fret ${unique()}`);
    await register(other.page, `Rival ${unique()}`);

    const token = await equip(page, 'Camion test', 'BA 1000 MD');
    await expect(page.getByText('En attente de son premier envoi')).toBeVisible();

    // Hier soir, le camion était au client : la carte des zones s'ouvre là.
    const road = drive('sotuba-hippodrome', 0);
    const start = Date.now() - lasts(road) - 9 * 60_000;
    await send(request, token, [position(start - 3 * 3600_000, 12.6622, -7.9812)]);
    await expect(page.getByText(/Le boîtier a parlé/)).toBeVisible();
    await page.getByRole('button', { name: 'J’ai copié le jeton' }).click();

    await page.goto('/zones');
    await page.getByRole('button', { name: 'Dessiner une zone' }).click();
    await expect(page.locator('canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Prendre le milieu de la carte' }).click();
    await page.getByLabel('Nom').fill('Client Hippodrome');
    await page.getByRole('button', { name: 'Enregistrer la zone' }).click();
    await expect(page.getByText('Zone enregistrée.')).toBeVisible();
    await expect(page.getByText('Alerte à l’entrée et à la sortie')).toBeVisible();

    // Le direct, sans jamais recharger.
    await page.goto('/');
    await expect(page.getByRole('status').getByText('Direct', { exact: true })).toBeVisible();
    await other.page.goto('/');
    await expect(other.page.getByRole('status').getByText('Direct', { exact: true })).toBeVisible();
    const row = page.getByRole('button', { name: /Camion test/ });
    await expect(row).toContainText(/Arrêté|Muet/);
    const trip = drive('sotuba-hippodrome', start);
    const half = Math.floor(trip.length / 2);
    await send(request, token, trip.slice(0, half));
    await expect(row).toContainText('45 km/h');
    await expect(page.getByRole('tab', { name: 'Alertes' })).toHaveText('Alertes ');
    await send(request, token, trip.slice(half));
    await expect(page.getByRole('tab', { name: /Alertes 1/ })).toBeVisible();
    await page.getByRole('tab', { name: /Alertes 1/ }).click();
    await expect(page.getByRole('tabpanel').getByText('Entrée : Client Hippodrome')).toBeVisible();
    await page.screenshot({ path: 'e2e/results/direct.png' });

    // Garé six minutes : le trajet est fini, nommé et posé sur les routes.
    await send(request, token, park('sotuba-hippodrome', start + lasts(trip) + 30_000, 8));
    await page.getByRole('tab', { name: 'Flotte' }).click();
    await expect(row).toContainText('Arrêté');
    await expect(async () => {
        await page.goto('/historique');
        await expect(page.getByText(/^À .*(Hippodrome|Medina|Missira)/i)).toBeVisible({ timeout: 1500 });
        await expect(page.getByText('Tracé du GPS')).toHaveCount(0, { timeout: 500 });
    }).toPass({ timeout: 60_000, intervals: [2000] });
    const hour = page.getByLabel('Heure de la journée');
    const before = Number(await hour.inputValue());
    await page.getByRole('button', { name: '300×' }).click();
    await page.getByRole('button', { name: 'Rejouer' }).click();
    await expect(async () => expect(Number(await hour.inputValue())).toBeGreaterThan(before + 200)).toPass({ timeout: 10_000 });
    await page.screenshot({ path: 'e2e/results/rejeu.png' });

    // L'autre organisation n'a rien vu passer.
    await expect(other.page.getByText('Aucun véhicule pour l’instant.')).toBeVisible();
    await expect(other.page.getByText('Camion test')).toHaveCount(0);
    await expect(other.page.getByText('Client Hippodrome')).toHaveCount(0);
    expect([...errors, ...other.errors]).toEqual([]);
});

test('une personne en lecture seule regarde, et un fichier déguisé est refusé', async ({ browser }) => {
    const { page, errors } = await open(browser);
    await register(page, `Fret ${unique()}`);
    await equip(page, 'Fourgon test', 'BB 2000 MD');

    await page.goto('/incidents');
    await page.getByRole('button', { name: 'Déclarer un incident' }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Véhicule', { exact: true }).selectOption({ label: 'Fourgon test' });
    await form.getByLabel('En quelques mots').fill('Pneu éclaté');
    const files = form.getByLabel('Photos ou PDF');
    await files.setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<?php echo "pas une photo";') });
    await expect(form.getByText('Formats acceptés')).toBeVisible();
    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await files.setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(pixel, 'base64') });
    await expect(form.getByText('Formats acceptés')).toHaveCount(0);
    await form.getByRole('button', { name: 'Déclarer' }).click();
    await expect(page.getByRole('heading', { name: 'Pneu éclaté' })).toBeVisible();
    await expect(page.getByText('photo.png')).toBeVisible();

    await page.goto('/equipe');
    await page.getByRole('button', { name: 'Inviter une personne' }).click();
    const invite = page.getByRole('dialog');
    await invite.getByLabel('Adresse e-mail').fill(`${unique()}@example.org`);
    await invite.getByText('Lecture seule').click();
    await invite.getByRole('button', { name: /Inviter|Envoyer/ }).click();
    const link = await invite.getByLabel('Lien d’invitation').inputValue();

    const guest = await open(browser);
    await guest.page.goto(link);
    await guest.page.getByLabel('Votre nom').fill('Jean Dembélé');
    await guest.page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
    await guest.page.getByRole('button', { name: /Rejoindre|Accepter|Entrer/ }).click();
    await expect(guest.page.getByText('Fourgon test')).toBeVisible();
    await expect(guest.page.getByRole('link', { name: 'Boîtiers GPS' })).toHaveCount(0);
    await guest.page.goto('/vehicules');
    await expect(guest.page.getByRole('link', { name: 'Fourgon test' })).toBeVisible();
    await expect(guest.page.getByRole('button', { name: 'Ajouter un véhicule' })).toHaveCount(0);
    expect((await guest.page.goto('/boitiers')).status()).toBe(403);
    expect([...errors, ...guest.errors]).toEqual([]);
});
