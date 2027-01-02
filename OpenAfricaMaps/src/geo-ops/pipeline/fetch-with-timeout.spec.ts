import { setTimeout as wait } from 'node:timers/promises';
import { fetchWithTimeout } from './fetch-with-timeout';

jest.mock('node:timers/promises', () => ({
  setTimeout: jest.fn().mockResolvedValue(undefined),
}));

const URL = 'https://data.humdata.org/api/3/action/package_show?id=cod-ab-dji';

describe('Download of the official boundaries', () => {
  const answer = jest.spyOn(globalThis, 'fetch');

  beforeEach(() => {
    answer.mockReset();
    jest.mocked(wait).mockClear();
  });
  afterAll(() => answer.mockRestore());

  it('tries again after a network cut, then after an error of the server', async () => {
    answer
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}'));

    expect((await fetchWithTimeout(URL, 1000)).status).toBe(200);
    expect(answer).toHaveBeenCalledTimes(3);
  });

  it('gives up after three attempts', async () => {
    answer.mockRejectedValue(new TypeError('fetch failed'));
    await expect(fetchWithTimeout(URL, 1000)).rejects.toThrow('fetch failed');
    expect(answer).toHaveBeenCalledTimes(3);
  });

  it('asks a silent server again', async () => {
    answer
      .mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))
      .mockResolvedValueOnce(new Response('{}'));
    expect((await fetchWithTimeout(URL, 30_000)).status).toBe(200);
  });

  it('asks once for an unknown country, and for a file that took minutes', async () => {
    answer.mockResolvedValueOnce(new Response('', { status: 404 }));
    expect((await fetchWithTimeout(URL, 1000)).status).toBe(404);

    answer.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    await expect(fetchWithTimeout(URL, 300_000)).rejects.toThrow('Aborted');
    expect(answer).toHaveBeenCalledTimes(2);
    expect(wait).not.toHaveBeenCalled();
  });
});
