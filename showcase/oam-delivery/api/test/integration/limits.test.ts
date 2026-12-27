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
