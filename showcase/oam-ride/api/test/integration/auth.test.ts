import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Session } from '@contract';
import { refreshTokens, users } from '../../src/db/schema.js';
import { PASSWORD, World } from './harness.js';

let world: World;
beforeAll(async () => {
  world = await World.open();
});
afterAll(() => world.close());

describe('comptes', () => {
  it('range le mot de passe sous forme d’empreinte', async () => {
    const client = await world.client();
    const [row] = await world.db.select().from(users).where(eq(users.id, client.id));
    expect(row!.passwordHash).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(client.session)).not.toContain('argon2');
  });

  it('ne crée jamais d’administrateur, même si on le demande', async () => {
    const { body } = await world.call<Session>('POST', '/auth/register', {
      name: 'Pirate',
      phone: '70000001',
      password: PASSWORD,
      role: 'admin',
    });
    expect(body.user.role).toBe('client');
  });

  it('refuse un numéro déjà pris, un numéro faux et un mot de passe court', async () => {
    const send = (phone: string, password = PASSWORD) =>
      world.call('POST', '/auth/register', { name: 'Awa Test', phone, password });
    expect((await send('70 00 00 02')).status).toBe(201);
    expect((await send('+223 70000002')).body).toMatchObject({ code: 'PHONE_TAKEN', field: 'phone' });
    expect((await send('123')).body).toMatchObject({ code: 'INVALID_INPUT', field: 'phone' });
    expect((await send('70000003', 'court')).body).toMatchObject({ field: 'password' });
  });

  it('répond pareil pour un numéro inconnu et un mauvais mot de passe', async () => {
    const client = await world.client();
    const wrong = await world.call('POST', '/auth/login', {
      phone: client.session.user.phone,
      password: 'pas le bon',
    });
    const unknown = await world.call('POST', '/auth/login', { phone: '79999999', password: PASSWORD });
    expect(wrong.status).toBe(401);
    expect(unknown).toEqual(wrong);
  });
});

describe('jetons', () => {
  const refresh = (refreshToken: string) =>
    world.call<Session>('POST', '/auth/refresh', { refreshToken });

  it('échange un jeton, et accepte l’ancien pendant le délai de grâce', async () => {
    const { session } = await world.client();
    const first = await refresh(session.refreshToken);
    expect(first.status).toBe(200);
    expect(first.body.refreshToken).not.toBe(session.refreshToken);
    // La réponse s'est perdue : l'appareil renvoie l'ancien.
    expect((await refresh(session.refreshToken)).status).toBe(200);
  });

  it('ferme toute la connexion quand un vieux jeton réapparaît', async () => {
    const { session } = await world.client();
    const { body: fresh } = await refresh(session.refreshToken);
    await world.db
      .update(refreshTokens)
      .set({ rotatedAt: sql`now() - interval '5 minutes'` })
      .where(eq(refreshTokens.userId, session.user.id));
    expect((await refresh(session.refreshToken)).status).toBe(401);
    expect((await refresh(fresh.refreshToken)).status).toBe(401);
  });

  it('déconnecte pour de bon', async () => {
    const { session } = await world.client();
    expect((await world.call('POST', '/auth/logout', { refreshToken: session.refreshToken })).status).toBe(204);
    expect((await refresh(session.refreshToken)).status).toBe(401);
  });

  it('change de mot de passe et ferme les autres appareils', async () => {
    const client = await world.client();
    const change = (current: string) =>
      client.call('POST', '/me/password', { current, next: 'un nouveau secret' });
    expect((await change('faux')).body).toMatchObject({ code: 'BAD_PASSWORD' });
    expect((await change(PASSWORD)).status).toBe(200);
    expect((await refresh(client.session.refreshToken)).status).toBe(401);
  });
});

describe('autorisations', () => {
  const ID = '00000000-0000-4000-8000-000000000000';
  const ADMIN_ROUTES = [
    ['GET', '/admin/overview'],
    ['GET', '/admin/stats'],
    ['GET', '/admin/fleet'],
    ['GET', '/admin/rides'],
    ['GET', `/admin/rides/${ID}`],
    ['POST', `/admin/rides/${ID}/cancel`],
    ['GET', '/admin/drivers'],
    ['GET', `/admin/drivers/${ID}`],
    ['PUT', `/admin/drivers/${ID}/review`],
    ['GET', '/admin/users'],
    ['PUT', `/admin/users/${ID}/suspension`],
    ['GET', '/admin/fares'],
    ['PUT', '/admin/fares'],
    ['POST', '/admin/fares/preview'],
    ['GET', '/admin/audit'],
  ] as const;
  const DRIVER_ROUTES = [
    ['GET', '/driver'],
    ['PUT', '/driver/online'],
    ['PUT', '/driver/vehicle'],
    ['GET', '/driver/earnings'],
    ['POST', '/driver/positions'],
    ['GET', '/driver/offer'],
    ['POST', `/driver/offers/${ID}/accept`],
    ['POST', `/driver/rides/${ID}/complete`],
    ['GET', '/driver/navigation'],
  ] as const;

  it('ferme chaque route à qui n’est pas connecté', async () => {
    for (const [method, path] of [
      ...ADMIN_ROUTES,
      ...DRIVER_ROUTES,
      ['GET', '/me'],
      ['POST', '/quotes'],
      ['POST', '/rides'],
      ['GET', '/geo/describe'],
    ] as const) {
      expect([path, (await world.call(method, path)).status]).toEqual([path, 401]);
      expect([path, (await world.call(method, path, undefined, 'faux.jeton.ici')).status]).toEqual([path, 401]);
    }
  });

  it('ferme l’administration aux clients et aux chauffeurs', async () => {
    const [client, driver] = await Promise.all([world.client(), world.driver('moto', null)]);
    for (const [method, path] of ADMIN_ROUTES) {
      expect([path, (await client.call(method, path)).status]).toEqual([path, 403]);
      expect([path, (await driver.call(method, path)).status]).toEqual([path, 403]);
    }
    for (const [method, path] of DRIVER_ROUTES) {
      expect([path, (await client.call(method, path)).status]).toEqual([path, 403]);
    }
    expect((await driver.call('POST', '/quotes')).status).toBe(403);
  });

  it('coupe un compte suspendu tout de suite, sans attendre la fin du jeton', async () => {
    const [admin, client] = await Promise.all([world.admin(), world.client()]);
    expect((await client.call('GET', '/me')).status).toBe(200);
    await admin.ok('PUT', `/admin/users/${client.id}/suspension`, { suspended: true });
    expect((await client.call('GET', '/me')).body).toMatchObject({ code: 'SUSPENDED' });
    expect((await admin.call('PUT', `/admin/users/${admin.id}/suspension`, { suspended: true })).status).toBe(409);
  });
});

it('limite les essais de connexion', async () => {
  const { config } = await import('../../src/config.js');
  const before = config().RATE_LIMIT_FACTOR;
  config().RATE_LIMIT_FACTOR = 1;
  try {
    const tries = await Promise.all(
      Array.from({ length: 14 }, () =>
        world.call('POST', '/auth/login', { phone: '78888888', password: 'essai' }),
      ),
    );
    expect(tries.filter((one) => one.status === 401)).toHaveLength(10);
    expect(tries.filter((one) => one.status === 429)).toHaveLength(4);
  } finally {
    config().RATE_LIMIT_FACTOR = before;
  }
});

it('arrête une adresse qui change de numéro à chaque essai', async () => {
  const { config } = await import('../../src/config.js');
  const before = config().RATE_LIMIT_FACTOR;
  // Un compteur déjà entamé par les autres tests compte aussi : on vise large.
  config().RATE_LIMIT_FACTOR = 1;
  try {
    const answers: number[] = [];
    for (let index = 0; index < 110; index += 1) {
      const phone = `7700${String(index).padStart(4, '0')}`;
      answers.push((await world.call('POST', '/auth/login', { phone, password: 'essai' })).status);
    }
    expect(answers.slice(100).every((status) => status === 429)).toBe(true);
    expect(answers).toContain(401);
  } finally {
    config().RATE_LIMIT_FACTOR = before;
  }
});
