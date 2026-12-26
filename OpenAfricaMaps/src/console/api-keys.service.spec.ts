import { ApiKeyKind } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import {
  ApiKeysService,
  generateSecretKey,
  sha256Hex,
} from './api-keys.service';

describe('ApiKeysService', () => {
  it('generates distinct SECRET and PUBLIC keys with SHA-256 digests', () => {
    const sec = generateSecretKey(ApiKeyKind.SECRET);
    const pub = generateSecretKey(ApiKeyKind.PUBLIC);
    expect(sec.startsWith('oam_live_')).toBe(true);
    expect(pub.startsWith('oam_pk_')).toBe(true);
    expect(sha256Hex(sec)).toMatch(/^[a-f0-9]{64}$/);
    expect(sha256Hex(sec)).not.toBe(sha256Hex(pub));
  });

  it('refuses unreadable scopes and sites instead of leaving the key unrestricted', async () => {
    const create = jest.fn();
    const update = jest.fn();
    const service = new ApiKeysService({
      apiKey: {
        create,
        update,
        findUnique: jest.fn().mockResolvedValue({ id: 'k1', rpm: 600 }),
      },
    } as unknown as PrismaService);

    await expect(
      service.createKey({ name: 'Typo', scopes: ['tiles', 'tyles'] }),
    ).rejects.toThrow('"scopes"');
    await expect(
      service.createKey({ name: 'Typo', allowedOrigins: ['https://'] }),
    ).rejects.toThrow('"allowedOrigins"');
    await expect(
      service.updateKey('k1', { scopes: ['route'] }),
    ).rejects.toThrow('"scopes"');
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    await service.onModuleDestroy();
  });

  it('creates, lists, rotates, revokes keys and buffers usage before flushing', async () => {
    const store = new Map<string, Record<string, unknown>>();
    const executeRaw = jest.fn().mockResolvedValue(1);
    const prismaMock = {
      $executeRaw: executeRaw,
      apiKey: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `key_${store.size + 1}`,
            ...data,
            revokedAt: null,
            lastUsedAt: null,
            createdAt: new Date('2026-11-19T10:00:00Z'),
            updatedAt: new Date('2026-11-19T10:00:00Z'),
          };
          store.set(String(row.id), row);
          return Promise.resolve(row);
        }),
        findMany: jest.fn(() =>
          Promise.resolve(
            [...store.values()].map((r) => ({
              ...r,
              usageDaily: [
                {
                  date: new Date().toISOString().slice(0, 10),
                  requests: 500,
                  units: 120_000,
                  errors: 3,
                },
              ],
            })),
          ),
        ),
        findUnique: jest.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve(store.get(where.id) ?? null),
        ),
        update: jest.fn(
          ({
            where,
            data,
          }: {
            where: { id: string };
            data: Record<string, unknown>;
          }) => {
            const cur = store.get(where.id);
            if (!cur) return Promise.reject(new Error('not found'));
            const next = { ...cur, ...data };
            store.set(where.id, next);
            return Promise.resolve(next);
          },
        ),
      },
      apiKeyUsageDaily: {
        findMany: jest.fn(() =>
          Promise.resolve([
            {
              date: '2026-11-19',
              requests: 500,
              units: 120_000,
              errors: 3,
              routeCounts: { routing: 300, geocode: 200 },
            },
          ]),
        ),
      },
    } as unknown as PrismaService;

    const svc = new ApiKeysService(prismaMock);
    try {
      const created = await svc.createKey({
        name: 'Client Dakar Express',
        kind: 'SECRET',
        scopes: ['routing', 'geocode'],
        rpm: 1200,
      });

      expect(created.key.startsWith('oam_live_')).toBe(true);
      expect(created.record.prefix.startsWith('oam_live_')).toBe(true);

      const active = await svc.getActiveKeys();
      expect(active).toHaveLength(1);
      expect(active[0].rpm).toBe(1200);
      expect(active[0].scopes?.has('routing')).toBe(true);

      // Multiple tile/API hits coalesce into a single DB flush instead of N writes
      svc.recordUsageAsync(created.record.id, 1, false, 'tiles');
      svc.recordUsageAsync(created.record.id, 1, false, 'tiles');
      svc.recordUsageAsync(created.record.id, 2, false, 'routing');
      expect(executeRaw).toHaveBeenCalledTimes(0);

      await svc.flushUsage();
      expect(executeRaw).toHaveBeenCalledTimes(1);

      const listed = await svc.listKeys();
      expect(listed[0].usage.monthUnits).toBe(120_000);

      const rotated = await svc.rotateKey(created.record.id);
      expect(rotated.key).not.toBe(created.key);

      await svc.revokeKey(created.record.id);
      const stored = store.get(created.record.id);
      expect(stored?.revokedAt).toBeInstanceOf(Date);

      const usage = await svc.usageReport({ days: 30 });
      expect(usage.totals.requests).toBe(500);
      expect(usage.byDomain.routing).toBe(300);
    } finally {
      await svc.onModuleDestroy();
    }
  });
});
