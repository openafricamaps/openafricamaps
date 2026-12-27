import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test as base, expect, type Browser, type Page } from '@playwright/test';
import type { AdminDriver, Page as PageOf, RideSummary, Session } from '../contract/index.js';
import { muteVoice } from './silence.js';

/**
 * Le `test` de tous les parcours : chaque fenêtre, même ouverte à la main par
 * `browser.newContext()`, naît muette.
 */
export const test = base.extend<object, { browser: Browser }>({
  browser: [
    async ({ browser }, use) => {
      const open = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await open(options);
        await context.addInitScript(muteVoice);
        return context;
      };
      await use(browser);
    },
    { scope: 'worker' },
  ],
  context: async ({ context }, use) => {
    await context.addInitScript(muteVoice);
    await use(context);
  },
});
export { expect };

/** Ce que le guidage a voulu dire. Échoue si la vraie voix est encore là. */
export async function spoken(page: Page): Promise<string[]> {
  const said = await page.evaluate(() => window.__said);
  expect(said, 'La synthèse vocale n’est pas neutralisée').toBeDefined();
  return said!;
}

export const API = 'http://localhost:4200';
export const CONSOLE = 'http://localhost:4201';
export const APP = 'http://localhost:4202';

/** Écrits par `pnpm db:seed`. Le mot de passe est celui de api/.env.example. */
export const ADMIN = '20000001';
export const CLIENT = '20000002';
export const DRIVER = '20000003';
export const PASSWORD =
  process.env.SEED_PASSWORD ??
  /^SEED_PASSWORD=(.+)$/m.exec(readFileSync(new URL('../api/.env.example', import.meta.url), 'utf8'))![1]!.trim();

export async function call<T>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
  const response = await fetch(API + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} : ${response.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

export const signIn = async (phone: string) =>
  (await call<Session>('POST', '/auth/login', undefined, { phone, password: PASSWORD })).accessToken;

/** Ferme les courses restées ouvertes après un essai interrompu. */
export async function clearRoad(admin: string): Promise<void> {
  const { items } = await call<PageOf<RideSummary>>('GET', '/admin/rides', admin);
  for (const { id, status } of items) {
    if (['searching', 'assigned', 'arrived', 'in_progress'].includes(status)) {
      await call('POST', `/admin/rides/${id}/cancel`, admin, { reason: 'Essai interrompu' });
    }
  }
  const fleet = await call<unknown[]>('GET', '/admin/fleet', admin);
  expect(fleet, 'Des chauffeurs sont en ligne : arrêtez `pnpm simulate` avant ce test').toHaveLength(0);
}

/** Un dossier de chauffeur neuf, à valider. */
export async function newDriver(): Promise<Pick<AdminDriver, 'name'> & { plate: string; token: string }> {
  const name = `Essai ${randomUUID().slice(0, 6)}`;
  const plate = `DM ${randomInt(1000, 9999)} MD`;
  const { accessToken } = await call<Session>('POST', '/auth/register-driver', undefined, {
    name,
    phone: `9${randomInt(1_000_000, 9_999_999)}`,
    password: randomUUID(),
    licence: 'ML-ESSAI-01',
    vehicle: { kind: 'moto', model: 'Sanili 125', color: 'Bleue', plate },
  });
  return { name, plate, token: accessToken };
}

/** Une page qui note ses propres erreurs. */
export function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}
