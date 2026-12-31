import { fetchCheckingRedirects } from './safe-fetch.util';

const START = 'https://data.example.org/file.zip';

describe('fetchCheckingRedirects', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  /** Answers each address with its redirect, or with a file. */
  function serve(redirects: Record<string, string>) {
    const mock = jest.fn((url: string) =>
      Promise.resolve(
        redirects[url]
          ? new Response(null, {
              status: 302,
              headers: { location: redirects[url] },
            })
          : new Response('file'),
      ),
    );
    global.fetch = mock;
    return () => mock.mock.calls.map(([url]) => url);
  }

  it('follows a public redirect, as HDX does towards its storage', async () => {
    const storage = 'https://s3.us-east-1.amazonaws.com/file.zip';
    const asked = serve({ [START]: storage });

    const response = await fetchCheckingRedirects(START);

    expect(await response.text()).toBe('file');
    expect(asked()).toEqual([START, storage]);
  });

  it.each([
    'http://169.254.169.254/latest/meta-data/',
    'https://127.0.0.1/',
    'https://redis.internal/',
    'http://data.example.org/file.zip',
    'http://other.example.org/file.zip',
  ])('does not follow a redirect to %s', async (target) => {
    const asked = serve({ [START]: target });

    await expect(fetchCheckingRedirects(START)).rejects.toThrow(/Refused/);
    expect(asked()).toEqual([START]);
  });

  it('checks every step, and the list of hosts', async () => {
    const step = 'https://github.com/file';
    serve({ [START]: step, [step]: 'https://10.0.0.5/' });
    await expect(fetchCheckingRedirects(START)).rejects.toThrow(/private/);

    serve({ [START]: 'https://evil.example/file' });
    await expect(
      fetchCheckingRedirects(START, {}, ['github.com']),
    ).rejects.toThrow(/outside allowlist/);
  });

  it('lets a mirror of the private network redirect to itself', async () => {
    const mirror = 'http://mirror.local/mali-latest.osm.pbf';
    const dated = 'http://mirror.local/mali-261230.osm.pbf';
    const asked = serve({ [mirror]: '/mali-261230.osm.pbf' });

    await fetchCheckingRedirects(mirror);
    expect(asked()).toEqual([mirror, dated]);
  });

  it('gives up on a loop', async () => {
    const asked = serve({ [START]: START });
    await expect(fetchCheckingRedirects(START)).rejects.toThrow(/Too many/);
    expect(asked()).toHaveLength(6);
  });
});
