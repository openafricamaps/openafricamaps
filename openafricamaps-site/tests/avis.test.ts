import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepFeedback, nextCountries, readFeedback } from '../src/avis';

describe('readFeedback', () => {
  it('keeps the known fields, cleaned', () => {
    expect(readFeedback({ message: ' Bonjour ', job: 'Livrer', country: 'SN', contact: ' ', other: 'x' }))
      .toEqual({ message: 'Bonjour', job: 'Livrer', country: 'SN', contact: null });
  });
  it('forgets a job or a country that is not in the lists', () => {
    expect(readFeedback({ message: 'a', job: 'Voler', country: 'FR' })).toMatchObject({ job: null, country: null });
  });
  it('refuses an empty, too long or wrong message', () => {
    for (const sent of [null, 'texte', {}, { message: ' ' }, { message: 3 }, { message: 'x'.repeat(2001) }, { message: 'a', contact: 'x'.repeat(121) }]) expect(readFeedback(sent)).toBeNull();
  });
});

it('offers the 53 countries that are not ready yet, in the language of the page', () => {
  for (const [lang, name] of [['en', 'Senegal'], ['fr', 'Sénégal']] as const) {
    const countries = nextCountries(lang);
    expect(countries).toHaveLength(53);
    expect(countries).toContainEqual({ code: 'SN', name });
    expect(countries.some(({ code }) => code === 'ML')).toBe(false);
  }
});

describe('keepFeedback', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it('opens an issue when there is a token, and says when GitHub refuses it', async () => {
    const github = vi.fn<(url: string, init: RequestInit) => Promise<Response>>().mockResolvedValue(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', github);
    vi.stubEnv('AVIS_GITHUB_TOKEN', 'secret');
    const long = `${'x'.repeat(80)}\nsuite`;
    await keepFeedback({ message: long, job: 'Livrer', country: null, contact: 'a@b.ml' });
    const [url, { headers, body }] = github.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/openafricamaps/avis/issues');
    expect(headers).toMatchObject({ authorization: 'Bearer secret' });
    expect(JSON.parse(String(body))).toEqual({
      title: `${'x'.repeat(69)}…`,
      body: `> ${'x'.repeat(80)}\n> suite\n\n**Métier** : Livrer\n\n**Contact** : a@b.ml`,
    });
    github.mockResolvedValue(new Response(null, { status: 401 }));
    await expect(keepFeedback({ message: 'a', job: null, country: null, contact: null })).rejects.toThrow('401');
  });
  it('adds one line for each message, even with line breaks', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'avis-'));
    try {
      const file = path.join(folder, 'dossier', 'avis.jsonl');
      vi.stubEnv('AVIS_FILE', file);
      await keepFeedback({ message: 'un\ndeux', job: null, country: null, contact: null });
      await keepFeedback({ message: 'trois', job: null, country: 'SN', contact: null });
      const lines = (await readFile(file, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
      expect(lines.map(({ message }) => message)).toEqual(['un\ndeux', 'trois']);
    } finally {
      await rm(folder, { recursive: true });
    }
  });
});
