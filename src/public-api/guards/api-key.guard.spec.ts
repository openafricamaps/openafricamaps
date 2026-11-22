import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PublicErrorCode } from '../public-api.errors';
import { RateLimitService } from '../rate-limit.service';
import type { RedisAtomicService } from '../../redis/redis-atomic.service';
import { ApiKeyGuard } from './api-key.guard';
import { ENDPOINT_SCOPE_KEY } from '../decorators/endpoint-scope.decorator';
import { RATE_LIMIT_COST_KEY } from '../decorators/rate-limit-cost.decorator';
import { PUBLIC_ASSET_KEY } from '../decorators/public-asset.decorator';

function makeContext(opts: {
  headers?: Record<string, string>;
  query?: Record<string, string>;
  scope?: string;
  cost?: number;
  isPublicAsset?: boolean;
}) {
  const headersSet = new Map<string, string>();
  const req: Record<string, unknown> = {
    headers: opts.headers ?? {},
    query: opts.query ?? {},
    ip: '127.0.0.1',
    requestId: 'req-test',
  };
  const res = {
    setHeader: jest.fn((k: string, v: string) => headersSet.set(k, v)),
  };
  const handler = () => {};
  const cls = class {};
  if (opts.scope) Reflect.defineMetadata(ENDPOINT_SCOPE_KEY, opts.scope, cls);
  if (opts.cost) Reflect.defineMetadata(RATE_LIMIT_COST_KEY, opts.cost, cls);
  if (opts.isPublicAsset) Reflect.defineMetadata(PUBLIC_ASSET_KEY, true, cls);

  const ctx = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
    getHandler: () => handler,
    getClass: () => cls,
  } as unknown as ExecutionContext;

  return { ctx, req, res };
}

describe('ApiKeyGuard', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  function createGuard(consumeMock?: jest.Mock) {
    const consume =
      consumeMock ??
      jest.fn().mockResolvedValue({
        allowed: true,
        limit: 600,
        remaining: 595,
        resetAt: 9999999999,
        retryAfterSeconds: 10,
      });
    const rateLimit = { consume } as unknown as RateLimitService;
    const guard = new ApiKeyGuard(rateLimit, new Reflector());
    return { guard, consume };
  }

  it('rejects missing or invalid keys and passes valid server keys', async () => {
    process.env.OAM_API_KEYS = 'secret-one';
    const { guard } = createGuard();

    await expect(
      guard.canActivate(makeContext({ scope: 'routing' }).ctx),
    ).rejects.toMatchObject({ code: PublicErrorCode.MISSING_API_KEY });

    await expect(
      guard.canActivate(
        makeContext({
          headers: { authorization: 'Bearer wrong' },
          scope: 'routing',
        }).ctx,
      ),
    ).rejects.toMatchObject({ code: PublicErrorCode.INVALID_API_KEY });

    const { ctx, req } = makeContext({
      headers: { authorization: 'Bearer secret-one' },
      scope: 'routing',
    });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect((req.apiContext as { callerId: string }).callerId).toMatch(/^key:/);
  });

  it('enforces OAM_PUBLIC_KEYS default browser scopes and origin whitelist', async () => {
    process.env.OAM_API_KEYS = '';
    process.env.OAM_PUBLIC_KEYS = 'pk_browser_1';
    process.env.OAM_KEY_ALLOWED_ORIGINS = 'app.mali.org,*.example.com';
    const { guard } = createGuard();

    // Missing origin fails
    await expect(
      guard.canActivate(
        makeContext({
          query: { key: 'pk_browser_1' },
          scope: 'tiles',
        }).ctx,
      ),
    ).rejects.toMatchObject({ code: PublicErrorCode.FORBIDDEN });

    // Wrong origin fails
    await expect(
      guard.canActivate(
        makeContext({
          headers: { origin: 'https://evil.site' },
          query: { key: 'pk_browser_1' },
          scope: 'tiles',
        }).ctx,
      ),
    ).rejects.toMatchObject({ code: PublicErrorCode.FORBIDDEN });

    // Forbidden scope for public key (routing not in default browser scopes)
    await expect(
      guard.canActivate(
        makeContext({
          headers: { origin: 'https://maps.example.com' },
          query: { key: 'pk_browser_1' },
          scope: 'routing',
        }).ctx,
      ),
    ).rejects.toMatchObject({ code: PublicErrorCode.FORBIDDEN });

    // Allowed scope + wildcard subdomain passes
    await expect(
      guard.canActivate(
        makeContext({
          headers: { origin: 'https://maps.example.com' },
          query: { key: 'pk_browser_1' },
          scope: 'tiles',
        }).ctx,
      ),
    ).resolves.toBe(true);
  });

  it('supports inline scopes, per-key rpm, RateLimitCost, and OAM_API_KEYS_FILE', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'oam-keys-'));
    try {
      const keyFile = join(dir, 'keys.json');
      writeFileSync(
        keyFile,
        JSON.stringify([{ key: 'file-key', scopes: ['routing'], rpm: 120 }]),
      );
      process.env.OAM_API_KEYS = 'inline-key|scopes=tiles,styles|rpm=300';
      process.env.OAM_API_KEYS_FILE = keyFile;

      const { guard, consume } = createGuard();

      await expect(
        guard.canActivate(
          makeContext({
            headers: { authorization: 'Bearer inline-key' },
            scope: 'geocode',
          }).ctx,
        ),
      ).rejects.toMatchObject({ code: PublicErrorCode.FORBIDDEN });

      await expect(
        guard.canActivate(
          makeContext({
            headers: { authorization: 'Bearer file-key' },
            scope: 'routing',
            cost: 5,
          }).ctx,
        ),
      ).resolves.toBe(true);

      expect(consume).toHaveBeenCalledWith(
        expect.stringMatching(/^key:/),
        120,
        5,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('works cleanly with a real in-memory RateLimitService fallback', async () => {
    process.env.OAM_API_KEYS = 'k-limit|rpm=3';
    const rl = new RateLimitService({
      incrementByWithTtl: () => Promise.resolve(null),
    } as unknown as RedisAtomicService);
    const guard = new ApiKeyGuard(rl, new Reflector());

    await expect(
      guard.canActivate(
        makeContext({
          headers: { authorization: 'Bearer k-limit' },
          cost: 2,
        }).ctx,
      ),
    ).resolves.toBe(true);

    await expect(
      guard.canActivate(
        makeContext({
          headers: { authorization: 'Bearer k-limit' },
          cost: 2,
        }).ctx,
      ),
    ).rejects.toMatchObject({ code: PublicErrorCode.RATE_LIMIT_EXCEEDED });
  });

  it('fails closed in production when no API keys are configured unless OAM_AUTH_MODE=open', async () => {
    process.env.NODE_ENV = 'production';
    process.env.OAM_API_KEYS = '';
    process.env.OAM_PUBLIC_KEYS = '';
    delete process.env.OAM_API_KEYS_FILE;
    delete process.env.OAM_AUTH_MODE;

    const { guard } = createGuard();
    await expect(
      guard.canActivate(makeContext({ scope: 'geocode' }).ctx),
    ).rejects.toMatchObject({ code: PublicErrorCode.INTERNAL_ERROR });

    process.env.OAM_AUTH_MODE = 'open';
    await expect(
      guard.canActivate(makeContext({ scope: 'geocode' }).ctx),
    ).resolves.toBe(true);
  });

  it('fails closed when OAM_API_KEYS_FILE is configured but unreadable', async () => {
    process.env.OAM_API_KEYS = '';
    process.env.OAM_PUBLIC_KEYS = '';
    process.env.OAM_API_KEYS_FILE = '/nonexistent/path/keys.json';

    const { guard } = createGuard();
    await expect(
      guard.canActivate(makeContext({ scope: 'tiles' }).ctx),
    ).rejects.toMatchObject({ code: PublicErrorCode.INTERNAL_ERROR });
  });

  it('rejects ?key= query auth on non-browser scopes such as geocode and routing', async () => {
    process.env.OAM_API_KEYS = 'secret-one';
    const { guard } = createGuard();

    await expect(
      guard.canActivate(
        makeContext({ query: { key: 'secret-one' }, scope: 'geocode' }).ctx,
      ),
    ).rejects.toMatchObject({ code: PublicErrorCode.FORBIDDEN });

    await expect(
      guard.canActivate(
        makeContext({ query: { key: 'secret-one' }, scope: 'tiles' }).ctx,
      ),
    ).resolves.toBe(true);
  });
});
