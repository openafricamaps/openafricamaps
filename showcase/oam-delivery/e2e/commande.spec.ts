import type { Order } from '../contract/index.js';
import { ADMIN, call, clearTable, CLIENT, COURIER, expect, MERCHANT, openConsole, Phone, signIn, test, watch } from './world.js';

/** À 700 m au sud de La Cuvette d'Oumou, et à 500 m à l'ouest. */
const HOME = { latitude: 12.6535, longitude: -7.9835 };
const COURIER_START = { latitude: 12.6592, longitude: -7.9898 };

test('un repas, du panier à la porte', async ({ browser }) => {
  test.setTimeout(420_000);
  const admin = await signIn(ADMIN);
  await clearTable(admin);

  const counter = await openConsole(browser, MERCHANT);
  const board = await openConsole(browser, ADMIN);
  const client = await Phone.open(browser, HOME);
  const courier = await Phone.open(browser, COURIER_START);
  const errors = [client.page, courier.page, counter, board].map(watch);

  await client.signIn(CLIENT);
  await courier.signIn(COURIER);
  await courier.tap('tab-tour');
  await courier.tap('service-switch');
  await courier.says('service-state', /En service/);

  let order!: Order;
  await test.step('le client choisit où livrer, puis deux plats', async () => {
    await client.tap('tab-market');
    await client.tap('deliver-to');
    await client.tap('spot-map');
    await client.tap('pick-here');
    await client.says('picked-place', /\S{4,}/);
    await client.write('place-note', 'Portail bleu, deuxième rue');
    await client.tap('place-confirm');
    await client.write('market-search', 'cuvette');
    await client.tap('shop-la-cuvette-d-oumou');
    await client.tap('product-riz-au-gras-add');
    await client.tap('product-riz-au-gras-add');
    await client.tap('product-bissap-add');
    await client.tap('open-cart');
    await client.says('quote-total', /3 300|\d F/);
  });

  await test.step('le prix affiché est celui du serveur', async () => {
    const shown = await client.words('quote-total');
    await client.tap('order-send');
    await client.says('order-status', /regarde votre commande/);
    [order] = (await call<Order[]>('GET', '/orders/active', await signIn(CLIENT))) as [Order];
    expect(order.itemsTotal).toBe(3300);
    expect(order.total).toBe(order.itemsTotal + order.fee);
    expect(shown.replace(/\D/g, '')).toContain(String(order.total));
    expect(order.dropoffNote).toBe('Portail bleu, deuxième rue');
  });

  const ticket = counter.getByTestId(`ticket-${order.code.replace(' ', '')}`);
  await test.step('le bon arrive au comptoir tout seul, et le commerce accepte', async () => {
    await expect(ticket).toBeVisible();
    await expect(ticket).toContainText('Riz au gras');
    await expect(ticket).toContainText('À recevoir du livreur');
    await ticket.getByRole('button', { name: 'Accepter' }).click();
    await client.says('order-status', /En préparation/);
  });

  await test.step('le livreur reçoit la course et la prend', async () => {
    await courier.says('offer', /La Cuvette/, 40_000);
    await courier.tap('offer-take');
    await expect(ticket).toContainText('Bakary');
    await ticket.getByRole('button', { name: 'C’est prêt' }).click();
    await client.says('order-status', /Le livreur va la chercher/);
  });

  await test.step('il roule jusqu’au commerce, guidé', async () => {
    await courier.ride();
    await client.says('order-status', /Le livreur la récupère/);
    const said = await courier.spoken();
    expect(said.some((text) => /^Dans \d+ mètres, .+\.$/.test(text)), said.join(' | ')).toBe(true);
    // Au « vous », comme tout le reste.
    expect(said.filter((text) => /\btu\b/i.test(text))).toEqual([]);
    expect(said.filter((text) => /Vous êtes arrivé/.test(text))).toHaveLength(1);
    await courier.tap(`pick-${order.code}`);
    await client.says('order-status', /En route vers/);
    await expect(ticket).toHaveCount(0);
  });

  await test.step('il roule jusqu’au client, qui le voit avancer', async () => {
    const before = (await call<Order>('GET', `/orders/${order.id}`, await signIn(CLIENT))).courierPosition;
    await courier.ride();
    await client.says('order-status', /Le livreur est là/);
    const after = (await call<Order>('GET', `/orders/${order.id}`, await signIn(CLIENT))).courierPosition;
    expect(after).not.toEqual(before);
  });

  await test.step('un faux code est refusé, le bon remet la commande', async () => {
    const secret = /\d{4}/.exec((await client.words('handover-code')).replace(/\s/g, ''))![0];
    // Le livreur ne le reçoit jamais.
    const seen = await call<Order>('GET', `/courier/orders/${order.id}`, await signIn(COURIER));
    expect(seen.handoverCode).toBeNull();
    await courier.code(secret === '0000' ? '1111' : '0000');
    await courier.says('code-failure', /bon code/);
    await courier.code(secret);
    await client.says('order-status', /Remise/);
    await courier.shows(/dès qu’il y a une course/);
  });

  await test.step('chacun garde sa trace', async () => {
    await counter.goto('http://localhost:4301/commerce/commandes', { waitUntil: 'domcontentloaded' });
    await expect(counter.getByText(order.code).first()).toBeVisible();
    await board.goto(`http://localhost:4301/admin/commandes/${order.id}`, { waitUntil: 'domcontentloaded' });
    await expect(board.getByText('Portail bleu, deuxième rue').first()).toBeVisible();
    await courier.tap('tab-earnings');
    await courier.shows(new RegExp(`${order.fee} F`));
  });
  // Chrome note chaque refus du serveur : le faux code en est un, et il n'y en a pas d'autre.
  expect(errors.flat()).toEqual([expect.stringContaining('422')]);
});
