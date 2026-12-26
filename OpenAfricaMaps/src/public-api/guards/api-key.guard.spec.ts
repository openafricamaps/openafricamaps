import { createHash } from 'node:crypto';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PublicErrorCode } from '../public-api.errors';
import { RateLimitService } from '../rate-limit.service';
import type {
  ActiveDbApiKey,
  ApiKeysService,
} from '../../console/api-keys.service';
import type { RedisAtomicService } from '../../redis/redis-atomic.service';
import { ApiKeyGuard } from './api-key.guard';
import { ENDPOINT_SCOPE_KEY } from '../decorators/endpoint-scope.decorator';
import { RATE_LIMIT_COST_KEY } from '../decorators/rate-limit-cost.decorator';

function makeContext(opts: {
  headers?: Record<string, string>;
  query?: Record<string, string>;
  scope?: string;
  cost?: number;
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

/** A key created with the admin API, as the guard receives it. */
function dbKey(
  secret: string,
  limits: { scopes?: string[]; allowedOrigins?: string[]; rpm?: number },
): ActiveDbApiKey {
  return {
    dbKeyId: `id_${secret}`,
    secretDigest: createHash('sha256').update(secret).digest(),
    scopes: limits.scopes ? new Set(limits.scopes) : null,
    allowedOrigins: limits.allowedOrigins ?? [],
    rpm: limits.rpm ?? 600,
    dailyQuota: null,
    todayUnits: 0,
  } as unknown as ActiveDbApiKey;
}

function keyStore(...keys: ActiveDbApiKey[]): ApiKeysService {
  return {
    getActiveKeys: () => Promise.resolve(keys),
    recordUsageAsync: jest.fn(),
  } as unknown as ApiKeysService;
}

describe('ApiKeyGuard', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  function createGuard(store?: ApiKeysService) {
    const consume = jest.fn().mockResolvedValue({
      allowed: true,
      limit: 600,
      remaining: 595,
      resetAt: 9999999999,
      retryAfterSeconds: 10,
    });
    const rateLimit = { consume } as unknown as RateLimitService;
    const guard = new ApiKeyGuard(rateLimit, new Reflector(), store);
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

  it('enforces the scopes and sites of a public key', async () => {
    process.env.OAM_API_KEYS = '';
    const { guard } = createGuard(
      keyStore(
        dbKey('pk_browser_1', {
          scopes: ['tiles', 'styles', 'geocode', 'places'],
          allowedOrigins: ['app.mali.org', '*.example.com'],
        }),
      ),
    );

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

  it('applies the scopes and limit of a key, and the cost of the endpoint', async () => {
    process.env.OAM_API_KEYS = 'env-key';
    const { guard, consume } = createGuard(
      keyStore(dbKey('limited', { scopes: ['routing'], rpm: 120 })),
    );
    const call = (key: string, scope: string) =>
      guard.canActivate(
        makeContext({
          headers: { authorization: `Bearer ${key}` },
          scope,
          cost: 5,
        }).ctx,
      );

    await expect(call('limited', 'geocode')).rejects.toMatchObject({
      code: PublicErrorCode.FORBIDDEN,
    });
    await expect(call('limited', 'routing')).resolves.toBe(true);
    expect(consume).toHaveBeenLastCalledWith(
      expect.stringMatching(/^key:/),
      120,
      5,
    );
    // Both kinds work side by side; a key of the environment has full access.
    await expect(call('env-key', 'geocode')).resolves.toBe(true);
    expect(consume).toHaveBeenLastCalledWith(
      expect.stringMatching(/^key:/),
      600,
      5,
    );
  });

  it('refuses to start when a removed key setting is still filled', () => {
    process.env.OAM_API_KEYS = 'secret-one';
    process.env.OAM_PUBLIC_KEYS = 'pk_old';
    // Even an API meant to be open: the operator must decide.
    process.env.OAM_AUTH_MODE = 'open';
    expect(() => createGuard()).toThrow('OAM_PUBLIC_KEYS');
  });

  it('works cleanly with a real in-memory RateLimitService fallback', async () => {
    process.env.OAM_API_KEYS = 'k-limit';
    process.env.OAM_RATE_LIMIT_PER_MINUTE = '3';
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
