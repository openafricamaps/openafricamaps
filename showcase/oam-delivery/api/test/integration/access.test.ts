import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import type { AdminShop, Order, OrderRow, OwnShop, Page, Product, Role, Session } from '@contract';
import {
  BOLIBANA,
  HIPPODROME,
  MEDINE,
  PASSWORD,
  shopInput,
  World,
  type Client,
  type Courier,
  type Merchant,
  type Person,
} from './harness.js';

let world: World;
let client: Client;
let courier: Courier;
let merchant: Merchant;
let admin: Person;

beforeAll(async () => {
  world = await World.open();
  [client, courier, merchant, admin] = await Promise.all([
    world.client(),
    world.courier(),
    world.merchant(),
    world.admin(),
  ]);
});
afterAll(() => world.close());

const NOBODY = '00000000-0000-4000-8000-000000000000';
const PUBLIC = [
  'GET /health',
  'GET /shops',
  'GET /shops/:id',
  'GET /images/:id',
  'POST /auth/register',
  'POST /auth/register-merchant',
  'POST /auth/register-courier',
  'POST /auth/login',
  'POST /auth/refresh',
  'POST /auth/logout',
];
const ANYONE = ['GET /me', 'PATCH /me', 'POST /me/password', 'GET /geo/place'];

/** Toutes les routes que le serveur a vraiment, lues dans Express : aucune ne peut être oubliée. */
function routes(): { method: string; path: string }[] {
  const express = world.app.getHttpAdapter().getInstance() as unknown as {
    router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
  };
  return express.router.stack.flatMap(({ route }) =>
    route
      ? Object.keys(route.methods).map((method) => ({ method: method.toUpperCase(), path: route.path }))
      : [],
  );
}

function rolesFor(path: string): Role {
  if (path.startsWith('/courier')) return 'courier';
  if (path.startsWith('/merchant')) return 'merchant';
  return path.startsWith('/admin') ? 'admin' : 'client';
}

describe('les portes', () => {
  it('sont toutes fermées sans connexion, et aux autres métiers', async () => {
    const all = routes();
    expect(all.length).toBeGreaterThan(60);
    const people: Record<Role, Person> = { client, courier, merchant, admin };
    const problems: string[] = [];
    for (const { method, path } of all) {
      const name = `${method} ${path}`;
      if (PUBLIC.includes(name)) continue;
      const url = path.replace(/:\w+/g, NOBODY);
      const anonymous = await world.call(method, url, method === 'GET' ? undefined : {});
      if (anonymous.status !== 401) problems.push(`${name} sans jeton : ${anonymous.status}`);
      if (ANYONE.includes(name)) continue;
      for (const role of ['client', 'courier', 'merchant', 'admin'] as const) {
        if (role === rolesFor(path)) continue;
        const { status } = await people[role].call(method, url, method === 'GET' ? undefined : {});
        if (status !== 403) problems.push(`${name} en ${role} : ${status}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('refusent un jeton faux, et un WebSocket sans jeton', async () => {
    expect((await world.call('GET', '/me', undefined, 'faux')).body.code).toBe('TOKEN_EXPIRED');
    const socket = world.socket();
    const error = await new Promise<Error>((resolve) => socket.on('connect_error', resolve));
    expect(error.message).toBe('SIGNED_OUT');
  });
});

describe('chacun chez soi', () => {
  it('cache la commande d’un autre, comme si elle n’existait pas', async () => {
    const order = await client.order(merchant.shop);
    const [stranger, otherCourier] = await Promise.all([world.client('Curieux'), world.courier()]);
    const rival = await world.merchant(HIPPODROME, 'Rival');
    expect(await stranger.refused('GET', `/orders/${order.id}`)).toBe('404 NOT_FOUND');
    expect(await stranger.refused('POST', `/orders/${order.id}/cancel`)).toBe('404 NOT_FOUND');
    expect(await rival.refused('GET', `/merchant/orders/${order.id}`)).toBe('404 NOT_FOUND');
    expect(await rival.refused('POST', `/merchant/orders/${order.id}/accept`, { prepMinutes: 5 })).toBe('404 NOT_FOUND');
    expect(await otherCourier.refused('GET', `/courier/orders/${order.id}`)).toBe('404 NOT_FOUND');
    for (const action of ['at-pickup', 'pick-up', 'at-door', 'leave']) {
      expect(await otherCourier.refused('POST', `/courier/orders/${order.id}/${action}`)).toMatch(/^4\d\d /);
    }
    expect((await client.read(order)).status).toBe('placed');
  });

  it('ne montre à chacun que ce dont il a besoin', async () => {
    const order = await client.order(merchant.shop, BOLIBANA);
    await merchant.ok('POST', `/merchant/orders/${order.id}/accept`, { prepMinutes: 0 });
    await courier.act(order, 'take');
    const atShop = await merchant.ok<Order>('GET', `/merchant/orders/${order.id}`);
    expect(atShop).toMatchObject({ handoverCode: null, dropoffNote: null });
    expect(atShop.dropoff).toMatchObject({ latitude: 12.64, landmark: null, plusCode: null });
    expect(atShop.route.coordinates).toEqual([]);
    const onBike = await courier.ok<Order>('GET', `/courier/orders/${order.id}`);
    expect(onBike).toMatchObject({ handoverCode: null, dropoffNote: 'Portail bleu' });
    expect(onBike.client.phone).toBeTruthy();

    for (const action of ['at-pickup', 'pick-up', 'at-door']) await courier.act(order, action);
    await courier.act(order, 'deliver', { code: order.handoverCode });
    // La remise faite, l'adresse et les numéros s'effacent de l'historique du livreur.
    const after = await courier.ok<Order>('GET', `/courier/orders/${order.id}`);
    expect(after).toMatchObject({ dropoffNote: null, client: { phone: null } });
    expect(after.route.coordinates).toEqual([]);
    const [row] = (await courier.ok<Page<OrderRow>>('GET', '/courier/orders')).rows;
    expect(row).toMatchObject({ code: order.code, status: 'delivered' });
  });

  it('ne laisse pas un commerçant toucher aux produits d’un autre', async () => {
    const rival = await world.merchant(HIPPODROME, 'Rival');
    const target = merchant.shop.products[0]!;
    expect(await rival.refused('DELETE', `/merchant/products/${target.id}`)).toBe('404 NOT_FOUND');
    expect(await rival.refused('PATCH', `/merchant/products/${target.id}/available`, { available: false })).toBe(
      '404 NOT_FOUND',
    );
  });
});

describe('les commerces et leur zone', () => {
  it('passent par une validation, avec une raison en cas de refus', async () => {
    const applicant = await world.merchant(HIPPODROME, 'Nouveau');
    await admin.ok('POST', `/admin/shops/${applicant.shop.id}/review`, { review: 'refused', note: 'Photo floue' });
    expect(await admin.refused('POST', `/admin/shops/${applicant.shop.id}/review`, { review: 'refused' })).toBe(
      '400 INVALID_INPUT',
    );
    expect((await applicant.ok<{ shop: OwnShop }>('GET', '/merchant/shop')).shop).toMatchObject({
      review: 'refused',
      reviewNote: 'Photo floue',
    });
    // Corrigé, le dossier revient dans la file.
    await applicant.ok('PUT', '/merchant/shop', shopInput(HIPPODROME, 'Nouveau et propre'));
    const waiting = await admin.ok<AdminShop[]>('GET', '/admin/shops?review=pending');
    expect(waiting.map((shop) => shop.name)).toEqual(['Nouveau et propre']);
    await admin.ok('POST', `/admin/shops/${applicant.shop.id}/review`, { review: 'approved' });
    const { rows } = await admin.ok<Page<{ action: string; target: string }>>('GET', '/admin/audit');
    expect(rows[0]).toMatchObject({ action: 'shop.approved', target: 'Nouveau et propre' });
  });

  it('ont une zone calculée en temps de moto', async () => {
    const small = await merchant.ok<OwnShop>('PUT', '/merchant/shop', { ...shopInput(MEDINE), zoneMinutes: 5 });
    const large = await merchant.ok<OwnShop>('PUT', '/merchant/shop', { ...shopInput(MEDINE), zoneMinutes: 30 });
    const height = ({ zone }: OwnShop) => {
      const lats = zone!.coordinates[0]!.map(([, latitude]) => latitude);
      return Math.max(...lats) - Math.min(...lats);
    };
    expect(height(large)).toBeGreaterThan(height(small) * 3);
  });
});

describe('les photos', () => {
  const upload = (body: Buffer) =>
    merchant.call<Product>('PUT', `/merchant/products/${merchant.shop.products[1]!.id}/photo`, body);

  it('sont réécrites, sans rien garder du fichier d’origine', async () => {
    const original = await sharp({ create: { width: 1200, height: 600, channels: 3, background: '#7a1037' } })
      .withExif({ IFD0: { Copyright: 'position secrete' } })
      .png()
      .toBuffer();
    const { body } = await upload(original);
    const response = await fetch(`${world.url}${body.photo}`);
    const saved = Buffer.from(await response.arrayBuffer());
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(await sharp(saved).metadata()).toMatchObject({ format: 'webp', width: 720, height: 720 });
    expect(saved.includes('position secrete')).toBe(false);
  });

  it('refusent ce qui n’est pas une image, ou qui est trop lourd', async () => {
    expect((await upload(Buffer.from('<script>alert(1)</script>'))).body.code).toBe('BAD_IMAGE');
    expect((await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).body.code).toBe('BAD_IMAGE');
    expect((await upload(Buffer.alloc(7_000_000))).status).toBe(413);
  });
});

describe('les comptes', () => {
  it('ne disent pas si un numéro existe', async () => {
    const login = (phone: string, password: string) =>
      world.call('POST', '/auth/login', { phone, password });
    const known = await login(client.session.user.phone, 'mauvais-mot');
    const unknown = await login('65999999', 'mauvais-mot');
    expect(known).toEqual(unknown);
    expect(known.status).toBe(401);
  });

  it('coupent tout de suite un compte suspendu, sur chaque appareil', async () => {
    const target = await world.client('À suspendre');
    const socket = await target.connect();
    const closed = new Promise((resolve) => socket.on('disconnect', resolve));
    await admin.ok('POST', `/admin/users/${target.id}/suspended`, { suspended: true, reason: 'Abus' });
    await closed;
    expect(await target.refused('GET', '/me')).toBe('403 SUSPENDED');
    const { refreshToken } = target.session;
    expect((await world.call('POST', '/auth/refresh', { refreshToken })).status).toBe(401);
    expect((await world.call('POST', '/auth/login', { phone: target.session.user.phone, password: PASSWORD })).body.code).toBe(
      'SUSPENDED',
    );
    expect(await admin.refused('POST', `/admin/users/${admin.id}/suspended`, { suspended: true })).toBe('409 YOURSELF');
  });

  it('renouvellent la session, et la ferment si un vieux jeton revient', async () => {
    const person = await world.client('Session');
    const old = person.session.refreshToken;
    const { body: fresh } = await world.call<Session>('POST', '/auth/refresh', { refreshToken: old });
    expect(fresh.refreshToken).not.toBe(old);
    await world.call('POST', '/auth/logout', { refreshToken: fresh.refreshToken });
    expect((await world.call('POST', '/auth/refresh', { refreshToken: fresh.refreshToken })).status).toBe(401);
  });
});
