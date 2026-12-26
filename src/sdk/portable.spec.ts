import { OamClient } from '../../packages/sdk/src';
import { originOf, queryString } from '../../packages/sdk/src/portable';

/** The SDK gives the same result where `URL` and `AbortSignal` fall short. */

/** `URL` as React Native has it up to 0.80: a slash is added to the address. */
class PartialUrl {
  private readonly address: string;
  constructor(address: string) {
    this.address = address.includes('?') ? address : `${address}/`;
  }
  toString() {
    return this.address;
  }
}

describe('on a platform with a partial URL and no AbortSignal.timeout', () => {
  const { URL: RealUrl } = globalThis;
  const realTimeout = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')!;

  beforeEach(() => {
    Object.assign(globalThis, { URL: PartialUrl });
    Object.assign(AbortSignal, { timeout: undefined });
  });
  afterEach(() => {
    Object.assign(globalThis, { URL: RealUrl });
    Object.defineProperty(AbortSignal, 'timeout', realTimeout);
  });

  it('asks for the right addresses', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: () => Promise.resolve({ data: [], meta: {}, attribution: [] }),
    });
    const client = new OamClient({
      baseUrl: 'https://maps.example.org:8443/',
      fetch: fetchMock,
    });
    await client.countries();
    await client.places({ q: "marché d'Or & co", near: [12.6, -8] });
    expect(fetchMock.mock.calls.map(([url]) => url as string)).toEqual([
      'https://maps.example.org:8443/v1/regions/countries',
      'https://maps.example.org:8443/v1/places?q=march%C3%A9+d%27Or+%26+co&near=12.6%2C-8',
    ]);
    expect(client.pmtilesUrl()).toBe(
      'https://maps.example.org:8443/v1/maps/tiles/basemap.pmtiles',
    );
    expect(client.legalUrl()).toBe('https://maps.example.org:8443/legal');
  });

  it('gives up after the timeout, with the usual error', async () => {
    const client = new OamClient({
      baseUrl: 'https://maps.example.org',
      timeoutMs: 20,
      // As in React Native: the reason of the signal is lost.
      fetch: (_url: unknown, init?: { signal?: AbortSignal | null }) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new Error('Aborted')),
          );
        }),
    });
    await expect(client.health()).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  });
});

it('leaves other failures as they are', async () => {
  const failure = new TypeError('Network request failed');
  const client = new OamClient({
    baseUrl: 'https://maps.example.org',
    fetch: () => Promise.reject(failure),
  });
  await expect(client.health()).rejects.toBe(failure);
});

it('writes queries as URLSearchParams does', () => {
  const text = 'a b+c&d=é/?#%~!\'()*-._"<>,;:@$[]{}|\\^`\u0644';
  expect(queryString({ [text]: text, n: 0, no: false })).toBe(
    `?${new URLSearchParams([
      [text, text],
      ['n', '0'],
      ['no', 'false'],
    ]).toString()}`,
  );
  expect(queryString({ a: undefined, b: '' })).toBe('');
});

it('reads the origin of an address', () => {
  expect(originOf('https://Maps.example.org/v1')).toBe(
    'https://maps.example.org',
  );
  expect(originOf('http://user:pass@localhost:3005/v1?a=b@c')).toBe(
    'http://localhost:3005',
  );
  expect(() => originOf('maps.example.org')).toThrow(TypeError);
});
