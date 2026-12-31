import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { World } from './harness.js';

// Les vraies limites, que les autres fichiers relâchent.
process.env.RATE_LIMIT_FACTOR = '1';
let world: World;

beforeAll(async () => {
  world = await World.open();
});
afterAll(() => world.close());

describe('la limitation des demandes', () => {
  it('arrête les essais de mot de passe sur un numéro, sans bloquer les autres', async () => {
    const login = (phone: string) => world.call('POST', '/auth/login', { phone, password: 'essai' });
    const answers: number[] = [];
    for (let index = 0; index < 12; index += 1) answers.push((await login('76000001')).status);
    expect(answers.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(answers.slice(10)).toEqual([429, 429]);
    expect((await login('76000002')).status).toBe(401);
  });

  it('arrête une adresse qui change de numéro à chaque essai', async () => {
    const attempt = (index: number) =>
      world.call('POST', '/auth/login', { phone: `7700${String(index).padStart(4, '0')}`, password: 'essai' });
    const answers: number[] = [];
    for (let index = 0; index < 110; index += 1) answers.push((await attempt(index)).status);
    expect(answers).toContain(401);
    expect(answers.slice(100).every((status) => status === 429)).toBe(true);
  });

  it('ne remet pas à zéro le compteur d’une personne connectée qui envoie un numéro', async () => {
    const { body: session } = await world.call<{ accessToken: string }>('POST', '/auth/register', {
      name: 'Awa',
      phone: '76000005',
      password: 'motdepasse',
    });
    const answers: number[] = [];
    for (let index = 0; index < 12; index += 1) {
      const body = { current: 'faux', next: 'motdepasse2', phone: `7800${index}000` };
      answers.push((await world.call('POST', '/me/password', body, session.accessToken)).status);
    }
    expect(answers.slice(0, 10)).not.toContain(429);
    expect(answers.slice(10)).toEqual([429, 429]);
  });

  it('refuse un corps trop gros et un champ de trop reste sans effet', async () => {
    const big = await world.call('POST', '/auth/login', { phone: '76000003', password: 'x'.repeat(70_000) });
    expect(big.status).toBe(413);
    const { body } = await world.call<{ user: { role: string } }>('POST', '/auth/register', {
      name: 'Malin',
      phone: '76000004',
      password: 'motdepasse',
      role: 'admin',
    });
    expect(body.user.role).toBe('client');
  });
});
