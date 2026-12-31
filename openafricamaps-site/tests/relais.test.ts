import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SITE = 'http://site.test';
const service = vi.fn<typeof fetch>();

/** A new relay each time: it counts the requests of the visitors. */
async function relay(path: string, init: RequestInit & { from?: string } = {}) {
  const { POST } = await import('../src/app/oam-server/[...path]/route');
  const headers = new Headers({ host: 'site.test', 'x-forwarded-for': init.from ?? '1.1.1.1', ...(init.headers as Record<string, string>) });
  return POST(new Request(`${SITE}/oam-server${path}`, { ...init, headers }));
}
const code = { authorization: 'Bearer code' };

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('fetch', service.mockReset().mockImplementation(async () => new Response('{}')));
});
afterEach(() => vi.unstubAllGlobals());

describe('the relay to the administration', () => {
  it('sends the code and the body to the service', async () => {
    const answer = await relay('/v1/admin/geo/countries?a=1', { method: 'POST', headers: code, body: '{"code":"ml"}' });
    expect(answer.status).toBe(200);
    const [url, sent] = service.mock.calls[0];
    expect(url).toBe('http://localhost:3005/v1/admin/geo/countries?a=1');
    expect(new Headers(sent?.headers).get('authorization')).toBe('Bearer code');
    expect(new TextDecoder().decode(sent?.body as ArrayBuffer)).toBe('{"code":"ml"}');
  });

  it('accepts a request without a body', async () => {
    expect((await relay('/v1/admin/geo/tiles-build', { method: 'POST', headers: code })).status).toBe(200);
  });

  it('refuses a request without a code before it reaches the service', async () => {
    expect((await relay('/v1/admin/geo/jobs')).status).toBe(401);
    expect(service).not.toHaveBeenCalled();
  });

  it('refuses the pages of another site and the other paths', async () => {
    expect((await relay('/v1/admin/geo/jobs', { headers: { ...code, origin: 'https://other.test' } })).status).toBe(403);
    for (const path of ['/v1/places', '/v1/admin/%2e%2e/places', '/metrics/x']) expect((await relay(path, { headers: code })).status).toBe(403);
    expect(service).not.toHaveBeenCalled();
  });

  it('refuses a heavy body, with or without its length', async () => {
    const heavy = 'x'.repeat(1024 * 1024 + 1);
    const announced = { ...code, 'content-length': String(heavy.length) };
    expect((await relay('/v1/admin/geo/places', { method: 'POST', headers: announced, body: heavy })).status).toBe(413);
    expect((await relay('/v1/admin/geo/places', { method: 'POST', headers: code, body: heavy })).status).toBe(413);
    expect((await relay('/v1/admin/geo/places', { method: 'POST', headers: code, body: heavy.slice(1) })).status).toBe(200);
    expect(service).toHaveBeenCalledTimes(1);
  });

  it('stops a visitor who sends too much, and no one else', async () => {
    for (let i = 0; i < 300; i++) expect((await relay('/health')).status).toBe(200);
    const refused = await relay('/health');
    expect([refused.status, refused.headers.get('retry-after')]).toEqual([429, '60']);
    // The visitor writes the start of the list, the proxy its end.
    expect((await relay('/health', { from: '9.9.9.9, 1.1.1.1' })).status).toBe(429);
    expect((await relay('/health', { from: '2.2.2.2' })).status).toBe(200);
  });
});
