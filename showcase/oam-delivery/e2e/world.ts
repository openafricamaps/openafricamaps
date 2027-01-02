import { readFileSync } from 'node:fs';
import { test as base, expect, type Browser, type Page } from '@playwright/test';
import type { AdminCourier, Order, Point, Quote, Session, SizeClass } from '../contract/index.js';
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

export const API = 'http://localhost:4300';
export const CONSOLE = 'http://localhost:4301';
export const APP = 'http://localhost:4302';

/** Écrits par `pnpm db:setup`. Le mot de passe est celui de api/.env.example. */
export const ADMIN = '20000001';
export const CLIENT = '20000002';
export const COURIER = '20000003';
export const MERCHANT = '20000004';
export const PASSWORD =
  process.env.SEED_PASSWORD ??
  /^SEED_PASSWORD=(.+)$/m.exec(readFileSync(new URL('../api/.env.example', import.meta.url), 'utf8'))![1]!.trim();

export async function call<T>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
  const response = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path} : ${response.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

export const signIn = async (phone: string) =>
  (await call<Session>('POST', '/auth/login', undefined, { phone, password: PASSWORD })).accessToken;

/** Ferme ce qu'un essai interrompu a laissé ouvert. */
export async function clearTable(admin: string): Promise<void> {
  const courier = await signIn(COURIER);
  for (const { id, status } of await call<Order[]>('GET', '/admin/orders/live', admin)) {
    const act = status === 'on_the_way' ? 'close' : 'cancel';
    await call('POST', `/admin/orders/${id}/${act}`, admin, { reason: 'Essai interrompu' });
  }
  await call('PUT', '/courier/online', courier, { online: false, position: null });
  const couriers = await call<AdminCourier[]>('GET', '/admin/couriers', admin);
  // Sans position depuis cinq minutes, un livreur ne reçoit plus rien : un simulateur coupé net ne gêne pas.
  const heard = ({ position }: AdminCourier) => position && Date.now() - Date.parse(position.at) < 300_000;
  expect(
    couriers.filter((one) => one.online && heard(one)).map(({ name }) => name),
    'Des livreurs sont en ligne : arrêtez `pnpm simulate` avant ce test',
  ).toEqual([]);
}

/** Un colis demandé par l'API, pour remplir une tournée. */
export async function send(token: string, from: Point, to: Point, contents: string, size: SizeClass = 'small'): Promise<Order> {
  const quote = await call<Quote>('POST', '/quotes', token, { kind: 'parcel', pickup: from, dropoff: to, size });
  return call<Order>('POST', '/orders', token, {
    quoteId: quote.options.find(({ vehicle }) => vehicle === 'moto')!.id,
    contents,
    payer: 'recipient',
    recipient: { name: 'Fanta Essai', phone: '66000001' },
  });
}

/** L'application, tenue par ses identifiants de sémantique : ils ne changent ni avec la langue ni avec le dessin. */
export class Phone {
  private constructor(readonly page: Page) {}

  static async open(browser: Browser, at: Point, { dark = false } = {}): Promise<Phone> {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'fr-FR',
      colorScheme: dark ? 'dark' : 'light',
      permissions: ['geolocation'],
      geolocation: at,
    });
    const page = await context.newPage();
    await page.goto(APP, { waitUntil: 'domcontentloaded' });
    return new Phone(page);
  }

  part(id: string) {
    return this.page.locator(`[flt-semantics-identifier="${id}"]`).first();
  }

  async tap(id: string): Promise<void> {
    await this.part(id).click();
  }

  /** Flutter ne crée le champ du navigateur qu'une fois touché : une lettre tapée trop tôt se perd. */
  async write(id: string, text: string): Promise<void> {
    const field = this.part(id);
    const input = field.locator('input, textarea').last();
    await expect(async () => {
      await field.locator('input, textarea').or(field).last().click();
      await expect(input).toBeFocused({ timeout: 2_000 });
      await this.page.keyboard.press('ControlOrMeta+A');
      await this.page.keyboard.type(text, { delay: 12 });
      expect(await input.inputValue()).toBe(text);
    }).toPass({ timeout: 30_000 });
  }

  /** Ce qu'un lecteur d'écran dirait de cette partie de l'écran. */
  async words(id: string): Promise<string> {
    return this.part(id).evaluate((node) =>
      [node, ...node.querySelectorAll('*')]
        .flatMap((one) => [
          one.getAttribute('aria-label') ?? '',
          ...[...one.childNodes].filter(({ nodeType }) => nodeType === 3).map(({ textContent }) => textContent ?? ''),
        ])
        .join(' ')
        .replace(/[\u00a0\u202f]/g, ' '),
    );
  }

  async says(id: string, text: string | RegExp, timeout = 20_000): Promise<void> {
    await expect(this.part(id)).toBeAttached({ timeout });
    await expect.poll(() => this.words(id).catch(() => ''), { timeout }).toMatch(text);
  }

  /** L'écran entier, quand le texte n'a pas d'identifiant. */
  async shows(text: string | RegExp, timeout = 20_000): Promise<void> {
    const read = () =>
      this.page.evaluate(() =>
        [...document.querySelectorAll('flt-semantics-host *')]
          .map((one) => `${one.getAttribute('aria-label') ?? ''} ${one.children.length ? '' : (one.textContent ?? '')}`)
          .join(' ')
          .replace(/[\u00a0\u202f]/g, ' '),
      );
    await expect.poll(read, { timeout }).toMatch(text);
  }

  async signIn(phone: string): Promise<void> {
    await this.part('tab-me').click({ timeout: 45_000 });
    await this.tap('open-sign-in');
    await this.write('phone', phone);
    await this.write('password', PASSWORD);
    await this.tap('sign-in-send');
    // Un livreur arrive sur sa tournée, un client reste où il était.
    await expect(this.part('sign-in-send')).toHaveCount(0);
  }

  /** Joue le trajet proposé sur la vraie route, puis se dit arrivé. */
  async ride(): Promise<void> {
    await this.tap('stop-go');
    await this.tap('play-route');
    await this.says('turn', /\S/, 30_000);
    // Sans position avant, « Simuler » choisit un départ, puis « Rouler » avance. Avec une, il avance tout de suite.
    // Le bouton peut alors s'effacer pendant le clic : sur une machine lente, le clic l'attendrait pour rien.
    const roll = this.part('play-route');
    await expect(async () => {
      if (await roll.isVisible()) await roll.click({ timeout: 2_000 });
      await expect(roll).toHaveCount(0, { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await this.says('trip-left', /Arrivé/, 150_000);
    await this.tap('arrived');
  }

  async code(digits: string): Promise<void> {
    for (const digit of digits) await this.tap(`key-${digit}`);
    await this.tap('deliver');
  }

  /** Ce que le guidage a voulu dire. Échoue si la vraie voix est encore là. */
  async spoken(): Promise<string[]> {
    const said = await this.page.evaluate(() => (window as Window & { __said?: string[] }).__said);
    expect(said, 'La synthèse vocale n’est pas neutralisée').toBeDefined();
    return said!;
  }
}

/** Le comptoir ou l'administration, dans un navigateur de bureau. */
export async function openConsole(browser: Browser, phone: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR' });
  const page = await context.newPage();
  await page.goto(`${CONSOLE}/connexion`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Numéro de téléphone').fill(phone);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrer' }).click();
  await page.waitForURL(/\/(commerce|admin)/);
  return page;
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
