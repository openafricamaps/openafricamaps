import { afterAll, beforeEach, vi } from 'vitest';
import { fakeSource } from '../fake-source';
import { testDatabaseUrl } from './database';
import { OAM_PLACE, oam } from './oam-double';

Object.assign(process.env, {
  DATABASE_URL: testDatabaseUrl(),
  APP_URL: 'http://localhost:4100',
  BETTER_AUTH_SECRET: 'secret-de-test-secret-de-test-secret',
  OAM_URL: 'http://localhost:1/v1',
  CITY_NAME: 'Bamako',
  CITY_COUNTRY: 'ml',
  CITY_CENTER: '12.6392,-8.0028',
  CITY_RADIUS_METERS: '15000',
  CITY_TIMEZONE: 'Africa/Bamako',
});

vi.mock('@/sources/oam-source', async () => {
  const { oam } = await import('./oam-double');
  return {
    oamSource: {
      id: 'oam',
      list: (query: never, cursor?: string) => oam.current.source.list(query, cursor),
      get: (id: string) => oam.current.source.get(id),
      count: (query: never) => oam.current.source.count(query),
    },
  };
});

vi.mock('@/server/geo', async (original) => {
  const { oam } = await import('./oam-double');
  return {
    ...(await original<typeof import('@/server/geo')>()),
    addressOf: async () => {
      if (oam.current.state.down) throw new Error('coupée');
      return {
        human: 'À 40 m au nord de Mairie',
        street: 'Rue 14',
        locality: { id: 'q1', name: 'Bolibana' },
        area: 'Commune III',
        plusCode: { global: '6CQXJXQX+R5', local: 'JXQX+R5' },
        country: 'ML',
      };
    },
  };
});

beforeEach(async () => {
  oam.current = fakeSource('oam', [OAM_PLACE]);
  const { db } = await import('@/db/client');
  await db().execute('truncate "user", place, contribution, audit_log, quota, guide_index cascade');
});

afterAll(async () => {
  await (globalThis as { oamPlacesPool?: { end(): Promise<void> } }).oamPlacesPool?.end();
});
