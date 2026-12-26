/**
 * The JavaScript SDK with the classes of React Native instead of those of
 * Node.js: its `URL` and `AbortSignal` are not the ones of browsers.
 */
import { OamClient } from '@openafricamaps/sdk';

type Fetch = (url: string, init: { signal: AbortSignal }) => Promise<unknown>;

const native = {
  URL: jest.requireActual<{ URL: unknown }>('react-native/Libraries/Blob/URL')
    .URL,
  URLSearchParams: jest.requireActual<{ URLSearchParams: unknown }>(
    'react-native/Libraries/Blob/URL',
  ).URLSearchParams,
  AbortController: jest.requireActual<{ AbortController: unknown }>(
    'react-native/src/private/webapis/dom/abort-api/AbortController',
  ).AbortController,
  AbortSignal: jest.requireActual<{ AbortSignal_public: unknown }>(
    'react-native/src/private/webapis/dom/abort-api/AbortSignal',
  ).AbortSignal_public,
  DOMException: undefined,
};
const globals = globalThis as unknown as Record<string, unknown>;
const before: Record<string, unknown> = {};

beforeAll(() => {
  for (const [name, value] of Object.entries(native)) {
    before[name] = globals[name];
    globals[name] = value;
  }
});
afterAll(() => Object.assign(globals, before));

const answering = (body: unknown) =>
  jest.fn<Promise<unknown>, Parameters<Fetch>>(() =>
    Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: () => Promise.resolve(body),
    }),
  );
const client = (fetch: unknown, timeoutMs?: number) =>
  new OamClient({
    baseUrl: 'https://maps.test/',
    apiKey: 'k',
    timeoutMs,
    fetch: fetch as typeof globalThis.fetch,
  });

it('writes the addresses the API expects', async () => {
  const fetch = answering({ data: [], meta: {}, attribution: [] });
  const oam = client(fetch);
  await oam.countries();
  await oam.search({ q: "Point G & l'hôpital", limit: 5 });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    'https://maps.test/v1/regions/countries',
    'https://maps.test/v1/places/search?q=Point+G+%26+l%27h%C3%B4pital&limit=5',
  ]);
  expect(oam.styleUrl('dark', { lang: 'fr' })).toBe(
    'https://maps.test/v1/maps/styles/dark?lang=fr&key=k',
  );
  expect(oam.legalUrl()).toBe('https://maps.test/legal');
});

it('gives up in time, with the same error as elsewhere', async () => {
  // As the `fetch` of React Native: the reason of the signal is lost.
  const silent = jest.fn<Promise<unknown>, Parameters<Fetch>>(
    (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () =>
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
        );
      }),
  );
  await expect(client(silent, 20).countries()).rejects.toMatchObject({
    name: 'TimeoutError',
  });
});
