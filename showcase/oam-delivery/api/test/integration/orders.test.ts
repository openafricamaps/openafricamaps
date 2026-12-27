import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuditEntry, AvailableOrder, Earnings, Order, OrderRow, Page, Quote, Sales, ShopCard } from '@contract';
import { orders, products, shops } from '../../src/db/schema.js';
import {
  BADALABOUGOU,
  BOLIBANA,
  HIPPODROME,
  MEDINE,
  next,
  SEGOU,
  waitFor,
  World,
  type Client,
  type Merchant,
} from './harness.js';

let world: World;
let client: Client;
let merchant: Merchant;

beforeAll(async () => {
  world = await World.open();
});
afterAll(() => world.close());
beforeEach(async () => {
  await world.reset();
  [client, merchant] = await Promise.all([world.client(), world.merchant()]);
});

describe('le marché', () => {
  it('range les commerces du plus proche au plus loin, et dit s’ils livrent', async () => {
    await world.merchant(BADALABOUGOU, 'Au bord du fleuve');
    const near = await client.ok<ShopCard[]>(
      'GET',
      `/shops?latitude=${MEDINE.latitude}&longitude=${MEDINE.longitude}`,
    );
    expect(near.map((shop) => shop.name)).toEqual(['Chez Test', 'Au bord du fleuve']);
    expect(near[0]).toMatchObject({ distanceMeters: 0, delivers: true, open: true });
    expect(near[1]!.distanceMeters).toBeGreaterThan(4_000);

    const far = await client.ok<ShopCard[]>(
      'GET',
      `/shops?latitude=${SEGOU.latitude}&longitude=${SEGOU.longitude}&delivering=1`,
    );
    expect(far).toEqual([]);
  });

  it('cherche dans les noms, les quartiers et les produits, sans se laisser tromper par %', async () => {
    const names = async (q: string) =>
      (await client.ok<ShopCard[]>('GET', `/shops?q=${encodeURIComponent(q)}`)).map((shop) => shop.name);
    expect(await names('chez')).toEqual(['Chez Test']);
    expect(await names('riz au')).toEqual(['Chez Test']);
    expect(await names('%')).toEqual([]);
    expect(await names("' or 1=1")).toEqual([]);
  });

  it('ne montre pas un commerce qui attend sa validation', async () => {
    await world.db.update(shops).set({ review: 'pending' }).where(eq(shops.id, merchant.shop.id));
    expect(await client.ok('GET', '/shops')).toEqual([]);
    expect(await client.refused('GET', `/shops/${merchant.shop.id}`)).toBe('404 NOT_FOUND');
  });
});

describe('le prix', () => {
  it('vient du serveur : trajet réel, produits de la base, frais du barème', async () => {
    const quote = await client.basket(merchant.shop, BOLIBANA, 2);
    const [option] = quote.options;
    expect(quote.options).toHaveLength(1);
    expect(quote.itemsTotal).toBe(3000);
    expect(option!.vehicle).toBe('moto');
    expect(option!.distanceMeters).toBeGreaterThan(2_500);
    expect(option!.route.coordinates.length).toBeGreaterThan(10);
    expect(option!.fee).toBe(500 + Math.ceil(((option!.distanceMeters - 2000) / 1000) * 4) * 25);
    expect(option!.total).toBe(3000 + option!.fee);
    expect(quote.dropoff.area).toBeTruthy();
  });

  it('refuse un panier impossible, avec une raison', async () => {
    const ask = (body: object) =>
      client.refused('POST', '/quotes', {
        kind: 'shop',
        shopId: merchant.shop.id,
        items: [{ productId: merchant.shop.products[0]!.id, quantity: 1 }],
        dropoff: BOLIBANA,
        ...body,
      });
    expect(await ask({ dropoff: SEGOU })).toBe('422 OUT_OF_ZONE');
    expect(await ask({ dropoff: MEDINE })).toBe('422 SAME_PLACE');
    expect(await ask({ items: [] })).toBe('400 INVALID_INPUT');
    expect(await ask({ items: [{ productId: merchant.shop.products[0]!.id, quantity: -2 }] })).toBe(
      '400 INVALID_INPUT',
    );
    const other = await world.merchant(HIPPODROME, 'Autre');
    expect(await ask({ items: [{ productId: other.shop.products[0]!.id, quantity: 1 }] })).toBe(
      '409 PRODUCT_GONE',
    );
    await merchant.ok('PUT', '/merchant/shop/paused', { paused: true });
    expect(await ask({})).toBe('409 SHOP_CLOSED');
  });

  it('propose les véhicules qui portent la marchandise, et dit quand le trajet est celui d’une voiture', async () => {
    const quote = await client.ok<Quote>('POST', '/quotes', {
      kind: 'goods',
      pickup: MEDINE,
      dropoff: BADALABOUGOU,
      size: 'bulky',
    });
    expect(quote.options.map((one) => one.vehicle)).toEqual(['tricycle', 'truck']);
    // Aucun moteur « tricycle » sur ce serveur : le SDK le dit, l'API le répète.
    expect(quote.options.every((one) => one.carRoute)).toBe(true);
    expect(
      await client.refused('POST', '/quotes', { kind: 'parcel', pickup: MEDINE, dropoff: SEGOU, size: 'small' }),
    ).toBe('422 OUT_OF_AREA');
  });
});

describe('la commande', () => {
  it('ne se passe qu’une fois, même envoyée deux fois en même temps', async () => {
    const quote = await client.basket(merchant.shop);
    const body = { quoteId: quote.options[0]!.id };
    const [first, second] = await Promise.all([
      client.ok<Order>('POST', '/orders', body),
      client.ok<Order>('POST', '/orders', body),
    ]);
    expect(first.id).toBe(second.id);
    expect((await client.ok<Page<OrderRow>>('GET', '/orders')).total).toBe(1);
  });

  it('refuse un prix d’un autre client, périmé ou changé', async () => {
    const quote = await client.basket(merchant.shop);
    const body = { quoteId: quote.options[0]!.id };
    const other = await world.client('Autre');
    expect(await other.refused('POST', '/orders', body)).toBe('409 QUOTE_EXPIRED');
    await world.db.update(products).set({ price: 9000 }).where(eq(products.id, quote.items[0]!.productId!));
    expect(await client.refused('POST', '/orders', body)).toBe('409 PRICE_CHANGED');
    await world.db.update(products).set({ available: false }).where(eq(products.id, quote.items[0]!.productId!));
    expect(await client.refused('POST', '/orders', body)).toBe('409 PRODUCT_GONE');
  });

  it('va du comptoir à la porte, et chacun voit chaque étape en direct', async () => {
    const courier = await world.courier();
    const [clientLive, shopLive, courierLive] = await Promise.all([
      client.connect(),
      merchant.connect(),
      courier.connect(),
    ]);

    const atCounter = next(shopLive, 'order', (order) => order.status === 'placed');
    const order = await client.order(merchant.shop, BOLIBANA, 2);
    expect((await atCounter).code).toBe(order.code);
    expect(order).toMatchObject({ status: 'placed', search: 'idle', courier: null });
    expect(order.handoverCode).toMatch(/^\d{4}$/);

    const offered = next(courierLive, 'offer');
    const preparing = next(clientLive, 'order', (one) => one.status === 'preparing');
    await merchant.ok('POST', `/merchant/orders/${order.id}/accept`, { prepMinutes: 10 });
    expect((await preparing).readyAt).toBeTruthy();
    const offer = await offered;
    expect(offer).toMatchObject({ orderId: order.id, title: 'Chez Test', fee: order.fee });
    expect(offer.approachSeconds).toBeGreaterThan(0);
    // L'adresse exacte et le code ne partent pas avec la proposition.
    expect(JSON.stringify(offer)).not.toContain(order.handoverCode);
    expect(JSON.stringify(offer)).not.toContain('Portail bleu');

    const found = next(clientLive, 'order', (one) => one.search === 'found');
    const tour = await courier.act(order, 'take');
    expect(tour.stops.map((stop) => stop.kind)).toEqual(['pickup', 'dropoff']);
    expect(tour.stops[1]).toMatchObject({ collect: order.total, note: 'Portail bleu' });
    const withCourier = await found;
    expect(withCourier.courier).toMatchObject({ name: 'Bakary Test', vehicle: 'moto' });
    expect(withCourier.eta?.stopsBefore).toBe(1);
    // Le plat est prêt dans dix minutes : la prévision en tient compte.
    expect(new Date(withCourier.eta!.arriveAt).getTime()).toBeGreaterThan(Date.now() + 10 * 60_000);

    await merchant.ok('POST', `/merchant/orders/${order.id}/ready`);
    await courier.move(MEDINE);
    await courier.act(order, 'at-pickup');
    const leaving = next(shopLive, 'order', (one) => one.status === 'on_the_way');
    await courier.act(order, 'pick-up');
    await leaving;

    const seen = next(clientLive, 'position');
    await courier.move({ latitude: 12.65, longitude: -7.995 });
    expect((await seen).position.latitude).toBeCloseTo(12.65);
    await courier.move(BOLIBANA);
    expect(await courier.refused('POST', `/courier/orders/${order.id}/deliver`, { code: '0000' })).toBe(
      '409 ORDER_MOVED',
    );
    await courier.act(order, 'at-door');

    const delivered = next(clientLive, 'order', (one) => one.status === 'delivered');
    const empty = await courier.act(order, 'deliver', { code: order.handoverCode });
    expect(empty.stops).toEqual([]);
    expect((await delivered).events.map((event) => event.type)).toEqual([
      'placed',
      'accepted',
      'courier_found',
      'ready',
      'at_pickup',
      'picked_up',
      'at_door',
      'delivered',
    ]);

    // L'argent : les frais au livreur, les produits au commerce.
    const earnings = await courier.ok<Earnings>('GET', '/courier/earnings');
    expect(earnings.today).toEqual({ amount: order.fee, count: 1 });
    expect(earnings.owed).toEqual([
      { shopId: merchant.shop.id, shopName: 'Chez Test', amount: 3000, count: 1 },
    ]);
    await merchant.ok('POST', `/merchant/orders/${order.id}/settle`);
    expect((await courier.ok<Earnings>('GET', '/courier/earnings')).owed).toEqual([]);
    const sales = await merchant.ok<Sales>('GET', '/merchant/sales');
    expect(sales).toMatchObject({ amount: 3000, count: 1, average: 3000, owed: 0 });
    expect(sales.products).toEqual([{ name: 'Riz au gras', quantity: 2, amount: 3000 }]);
    for (const socket of [clientLive, shopLive, courierLive]) socket.close();
  });

  it('accepte une étape renvoyée après une coupure, sans la compter deux fois', async () => {
    const courier = await world.courier();
    const order = await client.send(MEDINE, BOLIBANA);
    await courier.act(order, 'take');
    for (const action of ['at-pickup', 'at-pickup', 'pick-up', 'pick-up', 'at-door', 'at-door']) {
      await courier.act(order, action);
    }
    const code = await world.secretOf(order);
    await courier.act(order, 'deliver', { code });
    await courier.act(order, 'deliver', { code });
    const done = await client.read(order);
    expect(done.events.map((event) => event.type)).toEqual([
      'placed',
      'courier_found',
      'at_pickup',
      'picked_up',
      'at_door',
      'delivered',
    ]);
  });

  it('bloque les essais de code, et les compte même s’ils échouent', async () => {
    const courier = await world.courier();
    const order = await client.send(MEDINE, BOLIBANA);
    for (const action of ['take', 'at-pickup', 'pick-up', 'at-door']) await courier.act(order, action);
    const code = await world.secretOf(order);
    const wrong = code === '1234' ? '4321' : '1234';
    const attempt = (value: string) =>
      courier.refused('POST', `/courier/orders/${order.id}/deliver`, { code: value });
    for (let index = 0; index < 4; index += 1) expect(await attempt(wrong)).toBe('422 BAD_CODE');
    expect(await attempt(wrong)).toBe('429 CODE_LOCKED');
    // Même le bon code attend la fin de la pause.
    expect(await attempt(code)).toBe('429 CODE_LOCKED');
    await world.db.update(orders).set({ codeLockedUntil: new Date(0) }).where(eq(orders.id, order.id));
    await courier.act(order, 'deliver', { code });
    expect((await client.read(order)).status).toBe('delivered');
  });

  it('se rend au commerce si personne n’ouvre, après une attente', async () => {
    const courier = await world.courier();
    const order = await client.send(MEDINE, BOLIBANA);
    for (const action of ['take', 'at-pickup', 'pick-up', 'at-door']) await courier.act(order, action);
    const giveBack = { reason: 'Personne n’a répondu.' };
    expect(await courier.refused('POST', `/courier/orders/${order.id}/return`, giveBack)).toBe('409 WAIT_MORE');
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    await courier.act(order, 'return', giveBack);
    expect(await client.read(order)).toMatchObject({ status: 'returned', reason: giveBack.reason });
    expect((await courier.ok<Earnings>('GET', '/courier/earnings')).today.count).toBe(0);
  });

  it('se ferme par l’équipe quand le code est perdu, et le journal le dit', async () => {
    const [courier, admin] = await Promise.all([world.courier(), world.admin()]);
    const order = await client.send(MEDINE, BOLIBANA);
    for (const action of ['take', 'at-pickup', 'pick-up']) await courier.act(order, action);
    const reason = 'Le client confirme au téléphone.';
    // Le livreur n'a pas touché « arrivé » : cela ne doit pas bloquer l'équipe.
    await admin.ok('POST', `/admin/orders/${order.id}/close`, { reason });
    expect(await client.read(order)).toMatchObject({ status: 'delivered' });
    expect((await courier.tour()).stops).toEqual([]);
    const { rows } = await admin.ok<{ rows: AuditEntry[] }>('GET', '/admin/audit');
    expect(rows).toContainEqual(expect.objectContaining({ action: 'order.closed', details: reason }));
  });

  it('s’annule tant que rien n’est commencé', async () => {
    const first = await client.order(merchant.shop);
    expect((await client.ok<Order>('POST', `/orders/${first.id}/cancel`)).status).toBe('cancelled');
    const second = await client.order(merchant.shop);
    await merchant.ok('POST', `/merchant/orders/${second.id}/accept`, { prepMinutes: 5 });
    expect(await client.refused('POST', `/orders/${second.id}/cancel`)).toBe('409 TOO_LATE');
    await merchant.ok('POST', `/merchant/orders/${second.id}/refuse`, { reason: 'Plus de riz' });
    expect(await client.read(second)).toMatchObject({ status: 'refused', reason: 'Plus de riz' });
  });

  it('est refusée d’elle-même si le commerce ne répond pas', async () => {
    const order = await client.order(merchant.shop);
    const refused = await waitFor(async () => {
      const now = await client.read(order);
      return now.status === 'refused' && now;
    });
    expect(refused.reason).toContain('n’a pas répondu');
  });
});

describe('la recherche d’un livreur', () => {
  it('ne donne la commande qu’à un seul, même s’ils acceptent ensemble', async () => {
    const [a, b] = await Promise.all([world.courier(), world.courier()]);
    const order = await client.send(MEDINE, BOLIBANA);
    const answers = await Promise.all([
      a.call('POST', `/courier/orders/${order.id}/take`),
      b.call('POST', `/courier/orders/${order.id}/take`),
    ]);
    expect(answers.map((one) => one.status).sort()).toEqual([200, 409]);
  });

  it('propose aux plus proches, puis aux suivants', async () => {
    const at = (offset: number) => ({ latitude: MEDINE.latitude + offset, longitude: MEDINE.longitude });
    const [close, middle, far] = await Promise.all([
      world.courier('moto', at(0.002)),
      world.courier('moto', at(0.008)),
      world.courier('moto', at(0.03)),
    ]);
    const socket = await far.connect();
    const late = next(socket, 'offer');
    const order = await client.send(MEDINE, BOLIBANA);
    const offered = async (who: typeof close) =>
      (await who.ok<AvailableOrder[]>('GET', '/courier/available'))[0];
    expect((await offered(close))?.offeredUntil).toBeTruthy();
    expect((await offered(middle))?.offeredUntil).toBeTruthy();
    // Le troisième la voit au tableau, sans qu'elle lui soit proposée.
    expect(await offered(far)).toMatchObject({ orderId: order.id, offeredUntil: null });
    // Personne ne répond : la vague suivante vient à lui.
    expect((await late).orderId).toBe(order.id);
    socket.close();
  });

  it('s’arrête et le dit quand il n’y a personne, puis se relance', async () => {
    const order = await client.send(MEDINE, BOLIBANA);
    await waitFor(async () => (await client.read(order)).search === 'none');
    const courier = await world.courier();
    expect((await client.ok<Order>('POST', `/orders/${order.id}/search`)).search).toBe('searching');
    await courier.act(order, 'take');
    expect((await client.read(order)).courier?.name).toBe('Bakary Test');
  });

  it('ne propose pas un camion de marchandises à une moto', async () => {
    const moto = await world.courier('moto');
    const tricycle = await world.courier('tricycle');
    const order = await client.send(MEDINE, BADALABOUGOU, { size: 'bulky', vehicle: 'tricycle' });
    expect(await moto.ok('GET', '/courier/available')).toEqual([]);
    expect(await moto.refused('POST', `/courier/orders/${order.id}/take`)).toBe('409 WRONG_VEHICLE');
    expect(await tricycle.ok<AvailableOrder[]>('GET', '/courier/available')).toHaveLength(1);
    await tricycle.act(order, 'take');
  });

  it('redonne la commande aux autres quand le livreur renonce', async () => {
    const [first, second] = await Promise.all([world.courier(), world.courier()]);
    const order = await client.send(MEDINE, BOLIBANA);
    await first.act(order, 'take');
    await first.act(order, 'leave');
    expect(await client.read(order)).toMatchObject({ search: 'searching', courier: null });
    expect(await first.ok('GET', '/courier/available')).toEqual([]);
    await second.act(order, 'take');
  });

  it('demande d’être validé, en ligne, et pas déjà chargé', async () => {
    const pending = await world.courier('moto', null);
    expect(await pending.refused('PUT', '/courier/online', { online: true })).toBe('403 NOT_APPROVED');
    const order = await client.send(MEDINE, BOLIBANA);
    expect(await pending.refused('POST', `/courier/orders/${order.id}/take`)).toBe('403 NOT_APPROVED');
    const courier = await world.courier();
    await courier.act(order, 'take');
    expect(await courier.refused('PUT', '/courier/online', { online: false })).toBe('409 STILL_CARRYING');
  });
});
