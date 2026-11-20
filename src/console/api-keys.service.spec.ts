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

  it('creates, lists, rotates, revokes keys and computes 30d billing usage', async () => {
    const store = new Map<string, Record<string, unknown>>();
    const prismaMock = {
      apiKey: {
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `key_${store.size + 1}`,
            ...data,
            revokedAt: null,
            lastUsedAt: null,
            createdAt: new Date('2026-11-19T10:00:00Z'),
            updatedAt: new Date('2026-11-19T10:00:00Z'),
          };
          store.set(String(row.id), row);
          return row;
        }),
        findMany: jest.fn(async () =>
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
        findUnique: jest.fn(
          async ({ where }: { where: { id: string } }) =>
            store.get(where.id) ?? null,
        ),
        update: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { id: string };
            data: Record<string, unknown>;
          }) => {
            const cur = store.get(where.id);
            if (!cur) throw new Error('not found');
            const next = { ...cur, ...data };
            store.set(where.id, next);
            return next;
          },
        ),
      },
      apiKeyUsageDaily: {
        findMany: jest.fn(async () => [
          {
            date: '2026-11-19',
            requests: 500,
            units: 120_000,
            errors: 3,
            routeCounts: { routing: 300, geocode: 200 },
          },
        ]),
      },
    } as unknown as PrismaService;

    const svc = new ApiKeysService(prismaMock);
    const created = await svc.createKey({
      name: 'Client Dakar Express',
      kind: 'SECRET',
      scopes: ['routing', 'geocode'],
      rpm: 1200,
      planName: 'free',
    });

    expect(created.key.startsWith('oam_live_')).toBe(true);
    expect(created.record.prefix.startsWith('oam_live_')).toBe(true);

    const active = await svc.getActiveKeys();
    expect(active).toHaveLength(1);
    expect(active[0].rpm).toBe(1200);
    expect(active[0].scopes?.has('routing')).toBe(true);

    const listed = await svc.listKeys();
    expect(listed[0].usage.monthUnits).toBe(120_000);
    // free plan includes 100k -> 20k overage * $0.50 / 1k = $10.00
    expect(listed[0].usage.estimatedCostUsd).toBe(10);

    const rotated = await svc.rotateKey(created.record.id);
    expect(rotated.key).not.toBe(created.key);

    await svc.revokeKey(created.record.id);
    const stored = store.get(created.record.id);
    expect(stored?.revokedAt).toBeInstanceOf(Date);

    const usage = await svc.usageReport({ days: 30 });
    expect(usage.totals.requests).toBe(500);
    expect(usage.byDomain.routing).toBe(300);
  });
});
