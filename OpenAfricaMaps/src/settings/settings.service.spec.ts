import type { PrismaService } from '../prisma/prisma.service';
import { enabledProfiles } from '../geo-ops/routing/osrm-datasets';
import { availableModes } from '../public-api/routing/osrm/osrm.config';
import { matrixCacheKey } from '../public-api/routing/route-cache-keys';
import { configuredProvider } from '../tools/basemap-meta';
import { isFeatureOn } from './features';
import { applyChosen, setting } from './runtime-settings';
import { SettingsService } from './settings.service';

/** The table, in memory. */
function table(initial: Record<string, string> = {}) {
  const rows = new Map(Object.entries(initial));
  const model = {
    findMany: () =>
      Promise.resolve([...rows].map(([name, value]) => ({ name, value }))),
    findUnique: ({ where }: { where: { name: string } }) =>
      Promise.resolve(
        rows.has(where.name) ? { value: rows.get(where.name) } : null,
      ),
    deleteMany: ({ where }: { where: { name: string } }) =>
      Promise.resolve(rows.delete(where.name)),
    upsert: ({ create }: { create: { name: string; value: string } }) =>
      Promise.resolve(rows.set(create.name, create.value)),
  };
  const prisma = {
    setting: model,
    $transaction: (work: (tx: unknown) => Promise<void>) =>
      work({ setting: model }),
  };
  return {
    rows,
    model,
    service: new SettingsService(prisma as unknown as PrismaService),
  };
}

describe('SettingsService', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.OAM_BASEMAP_PROVIDER = 'protomaps';
    process.env.OAM_PROFILES = 'car,moto';
    process.env.OSRM_MOTO_URL = 'http://moto';
    process.env.OSRM_FOOT_URL = 'http://foot';
    delete process.env.OAM_ETA_FACTOR;
  });
  afterEach(() => {
    process.env = { ...env };
    applyChosen(new Map());
  });

  it('puts the choice of the administration before .env, then goes back', async () => {
    const { service } = table();
    const { settings } = await service.change({
      settings: { OAM_BASEMAP_PROVIDER: 'oam' },
    });
    expect(settings.OAM_BASEMAP_PROVIDER).toEqual({
      value: 'oam',
      source: 'admin',
      initial: 'protomaps',
      rule: { type: 'choice', choices: ['oam', 'protomaps'] },
    });
    expect(configuredProvider()).toBe('oam');

    const back = await service.change({
      settings: { OAM_BASEMAP_PROVIDER: null },
    });
    expect(back.settings.OAM_BASEMAP_PROVIDER.source).toBe('env');
    expect(back.settings.OAM_ETA_FACTOR.source).toBe('default');
    expect(configuredProvider()).toBe('protomaps');
  });

  it('adds and removes a travel mode without a restart', async () => {
    const { service } = table();
    expect(availableModes()).toEqual(['driving', 'motorcycle']);
    await service.change({ settings: { OAM_PROFILES: 'car,foot' } });
    expect(availableModes()).toEqual(['driving', 'walking']);
    expect(enabledProfiles()).toEqual(['car', 'foot']);
  });

  it('never serves an answer computed with the previous settings', async () => {
    const point = { latitude: 12.6, longitude: -8 };
    const key = () =>
      matrixCacheKey({
        origins: [point],
        destinations: [point],
        mode: 'driving',
      });
    const { service } = table();
    const before = key();
    await service.change({ settings: { OAM_ETA_FACTOR: '1.2' } });
    expect(key()).not.toBe(before);
    await service.change({ settings: { OAM_ETA_FACTOR: null } });
    expect(key()).toBe(before);
  });

  it.each([
    ['OAM_BASEMAP_PROVIDER', 'google'],
    ['OAM_BASEMAP_PROVIDER', ''],
    ['OAM_UPDATE_SCHEDULE', 'sometimes'],
    ['OAM_UPDATE_WINDOW', '25:00-05:00'],
    ['OAM_PROFILES', 'moto'],
    ['OAM_PROFILES', 'car,boat'],
    ['OAM_ETA_FACTOR', '0'],
    ['OAM_RATE_LIMIT_PER_MINUTE', '-1'],
    ['OAM_ADMIN_TOKEN', 'mine'],
  ])('refuses %s=%s and changes nothing', async (name, value) => {
    const { service, rows } = table();
    await expect(
      service.change({
        settings: { OAM_TILES_AFTER_IMPORT: 'false', [name]: value },
      }),
    ).rejects.toThrow(name);
    expect(rows.size).toBe(0);
  });

  it('switches off a feature and those that need it', async () => {
    const { service } = table();
    const { features } = await service.change({ features: { routing: false } });
    expect(features).toMatchObject({ routing: false, isochrone: true });
    for (const feature of ['routing', 'eta', 'isochrone', 'navigation']) {
      expect(isFeatureOn(feature)).toBe(false);
    }
    expect(isFeatureOn('places')).toBe(true);

    await service.change({ features: { offlineMaps: false, routing: true } });
    expect(isFeatureOn('isochrone')).toBe(true);
    expect(isFeatureOn('offlineMaps')).toBe(false);
  });

  it('refuses to switch off what everything else needs', async () => {
    await expect(
      table().service.change({ features: { search: false } }),
    ).rejects.toThrow('search');
  });

  it('ignores an unusable row and keeps the others', async () => {
    const { service } = table({
      OAM_PROFILES: 'boat',
      OAM_BASEMAP_PROVIDER: 'oam',
    });
    await service.refresh();
    expect(setting('OAM_PROFILES')).toBe('car,moto');
    expect(configuredProvider()).toBe('oam');
  });

  it('keeps the last values while the database does not answer', async () => {
    const { service, model } = table({ OAM_BASEMAP_PROVIDER: 'oam' });
    await service.refresh();
    model.findMany = () => Promise.reject(new Error('down'));
    await service.refresh();
    expect(configuredProvider()).toBe('oam');
  });

  it('follows .env, and says what to do, before the database is migrated', async () => {
    const { service, model } = table();
    const missing = Object.assign(new Error('no table'), { code: 'P2021' });
    model.findMany = () => Promise.reject(missing);
    model.upsert = () => Promise.reject(missing);
    await service.refresh();
    expect(service.view().settings.OAM_PROFILES.source).toBe('env');
    await expect(
      service.change({ settings: { OAM_PROFILES: 'car' } }),
    ).rejects.toThrow('migrate');
  });
});
