import type { Order, Tour } from '../contract/index.js';
import { ADMIN, call, clearTable, CLIENT, COURIER, expect, Phone, send, signIn, test, watch } from './world.js';

const START = { latitude: 12.6592, longitude: -7.9898 };
const POSTE = { latitude: 12.6596, longitude: -7.9851 };
/** Donnés dans un ordre qui fait zigzaguer. */
const DOORS = [
  { latitude: 12.6452, longitude: -7.9922 },
  { latitude: 12.6655, longitude: -7.9722 },
  { latitude: 12.6535, longitude: -7.9835 },
];

test('trois colis, une seule tournée', async ({ browser }) => {
  test.setTimeout(240_000);
  await clearTable(await signIn(ADMIN));
  const [client, rider] = await Promise.all([signIn(CLIENT), signIn(COURIER)]);
  const phone = await Phone.open(browser, START);
  const errors = watch(phone.page);
  await phone.signIn(COURIER);
  await phone.tap('tab-tour');
  await phone.tap('service-switch');
  await phone.says('service-state', /En service/);

  const orders: Order[] = [];
  for (const [index, door] of DOORS.entries()) {
    const order = await send(client, POSTE, door, `Colis ${index + 1}`);
    orders.push(order);
    await phone.says('offer', new RegExp(`Colis|${order.code}`), 40_000);
    await phone.tap('offer-take');
    await expect(phone.part('offer')).toHaveCount(0);
  }

  const read = () => call<Tour>('GET', '/courier/tour', rider);
  let tour = await read();
  await test.step('l’ordre des arrêts est calculé, pas celui des demandes', async () => {
    const ids = tour.stops.map(({ id }) => id);
    for (const { id } of orders) expect(ids.indexOf(`pickup:${id}`)).toBeLessThan(ids.indexOf(`dropoff:${id}`));
    expect(['optimize', 'matrix']).toContain(tour.method);
    // Le plus proche du départ d'abord, puis sans revenir sur ses pas.
    const straight = orders.map(({ id }) => ids.indexOf(`dropoff:${id}`));
    expect(straight).not.toEqual([...straight].sort((a, b) => a - b));
    await phone.shows(/6 arrêts/);
  });

  await test.step('l’application mène d’un arrêt au suivant, dans cet ordre', async () => {
    for (let left = tour.stops.length; left > 0; left--) {
      const [stop] = tour.stops;
      const order = orders.find(({ id }) => id === stop!.orders[0]!.id)!;
      await phone.tap('stop-details');
      await phone.tap('stop-arrived');
      if (stop!.kind === 'pickup') {
        await phone.tap(`pick-${order.code}`);
      } else {
        await phone.shows(/Recevoir en espèces/);
        const { handoverCode } = await call<Order>('GET', `/orders/${order.id}`, client);
        await phone.code(handoverCode!);
      }
      await expect.poll(async () => (await read()).stops.length, { timeout: 20_000 }).toBe(left - 1);
      tour = await read();
    }
  });

  await phone.shows(/dès qu’il y a une course/);
  for (const { id } of orders) {
    expect((await call<Order>('GET', `/orders/${id}`, client)).status).toBe('delivered');
  }
  expect(errors).toEqual([]);
});
