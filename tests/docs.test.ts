import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANGS } from '../src/langue';
import { AGENTS, agentPrompt, otherAgent } from '../src/docs/agents';
import { APIS, FAMILIES } from '../src/docs/apis';
import { SAME, SENTENCES, sentences } from '../src/docs/apis.fr';
import { look } from '../src/docs/look';
import { anchor, parseMarkdown } from '../src/docs/markdown';
import { apisIn, GUIDES, slugsIn, twin } from '../src/docs/pages';
import saved from '../src/docs/reponses.json';
import { llmsIndex, pageMarkdown, searchIndex } from '../src/docs/source';

const endpoints = APIS.flatMap(({ endpoints }) => endpoints);
const declared = saved.declared as Record<string, { api: string; params: string[] }>;
/** Told in the text of another endpoint: the same service, asked in another way. */
const MENTIONED = ['GET /v1/maps/tiles/admin/{z}/{x}/{y}', 'GET /v1/routes/map-matching', 'GET /v1/routes/optimize'];

describe('documentation', () => {
  it('keeps the families and the names of the service', () => {
    expect(FAMILIES.map(({ name, apis }) => ({ name, apis: apis.map((api) => api.name) }))).toEqual(saved.families);
  });

  it('describes every address, under the right product', () => {
    const described = APIS.flatMap((api) => api.endpoints.map(({ method, path }) => [`${method} ${path}`, api.name]));
    const expected = Object.entries(declared).filter(([address]) => !MENTIONED.includes(address)).map(([address, { api }]) => [address, api]);
    expect(described.sort()).toEqual(expected.sort());
  });

  it.each(endpoints.map((endpoint) => [`${endpoint.method} ${endpoint.path}`, endpoint] as const))('describes the parameters of %s', (address, { params = [], id, file }) => {
    expect(params.map(({ name }) => name).sort()).toEqual(declared[address].params);
    for (const lang of LANGS) expect(id in saved.answers[lang]).toBe(!file);
  });

  it('gives each endpoint its own anchor', () => {
    expect(new Set(endpoints.map(({ id }) => id)).size).toBe(endpoints.length);
  });

  it.each(LANGS)('has only links that lead somewhere, in %s', (lang) => {
    const guides = GUIDES.map(({ slug }) => slug[lang]);
    expect(readdirSync(`src/docs/guides/${lang}`).sort()).toEqual(guides.map((slug) => `${slug}.md`).sort());
    const read = (slug: string) => readFileSync(`src/docs/guides/${lang}/${slug}.md`, 'utf8');
    const anchors = new Map<string, string[]>([
      ...apisIn(lang).map(({ slug, endpoints }): [string, string[]] => [slug, endpoints.map(({ id }) => id)]),
      ...guides.map((slug): [string, string[]] => [slug, parseMarkdown(read(slug)).flatMap((block) => (block.kind === 'heading' ? [block.id] : []))]),
    ]);
    const links = [JSON.stringify(apisIn(lang)), ...guides.map(read)].flatMap((text) => [...text.matchAll(/\]\(\/docs\/([\w-]+)(?:#([\w-]+))?\)/g)]);
    expect(links.length).toBeGreaterThan(10);
    for (const [, page, part] of links) {
      expect(anchors.has(page), page).toBe(true);
      if (part) expect(anchors.get(page), `${page}#${part}`).toContain(part);
    }
    // The search and the index for the agents lead to the same places.
    for (const [, page, part] of [...searchIndex(lang).map(({ href }) => href), ...llmsIndex(lang, '').split(/[()\s]/)].flatMap((text) => [...text.matchAll(/^(?:\/fr)?\/docs\/([\w-]+)(?:\.md)?(?:#([\w-]+))?$/g)])) {
      expect(anchors.has(page), page).toBe(true);
      if (part) expect(anchors.get(page), `${page}#${part}`).toContain(part);
    }
    expect(existsSync('public/docs/image-de-carte.webp')).toBe(true);
  });

  it('is whole in French', () => {
    expect(sentences(FAMILIES).filter((text) => !(text in SENTENCES) && !SAME.has(text))).toEqual([]);
    // A sentence that is not used any more goes away.
    const used = new Set(sentences(FAMILIES));
    expect(Object.keys(SENTENCES).filter((text) => !used.has(text))).toEqual([]);
  });

  it('finds the same page in the other language', () => {
    expect(twin('en', 'fr', 'migrate')).toBe('migrer');
    expect(twin('fr', 'en', 'hors-ligne')).toBe('offline');
    expect(slugsIn('en').map((slug) => twin('fr', 'en', twin('en', 'fr', slug)))).toEqual(slugsIn('en'));
  });

  it.each([
    ['en', 'geofence', '/docs/geofencing#geofence'], ['en', '/v1/routes/optimize/fleet', '/docs/route-optimization#fleet'], ['en', 'flutter', '/docs/flutter'],
    ['fr', 'plusieurs livreurs', '/fr/docs/route-optimization#fleet'], ['fr', 'reseau', '/fr/docs/hors-ligne'], ['fr', 'Réseau', '/fr/docs/hors-ligne'],
  ] as const)('searches in %s for "%s"', (lang, query, href) => {
    expect(look(searchIndex(lang), query).flatMap(({ found }) => found).slice(0, 6).map((item) => item.href)).toContain(href);
  });

  it('finds nothing for a word that is not there', () => {
    expect(look(searchIndex('en'), 'xylophone')).toEqual([]);
    expect(look(searchIndex('en'), '  ')[0].found.length).toBeGreaterThan(3);
  });

  it('gives each page as Markdown, and a prompt for each agent', () => {
    for (const lang of LANGS) for (const slug of slugsIn(lang)) expect(pageMarkdown(lang, slug, 'https://site.test'), slug).toMatch(/^# /);
    expect(pageMarkdown('en', 'nope', '')).toBeNull();
    for (const agent of AGENTS) {
      expect(existsSync(`public/agents/${agent.id}.svg`)).toBe(true);
      expect(agentPrompt(agent, 'en', 'https://site.test')).toContain('https://site.test/llms.txt');
      expect(agentPrompt(agent, 'fr', 'https://site.test')).toContain('https://site.test/fr/llms.txt');
      expect(agentPrompt(agent, 'en', 'https://site.test')).toContain(agent.file);
    }
  });

  it('has a prompt for an agent that is not in the list', () => {
    expect(agentPrompt(otherAgent('en'), 'en', 'https://site.test')).toContain('write them in the instructions file you read');
    expect(agentPrompt(otherAgent('fr'), 'fr', 'https://site.test')).toContain('écris-les dans le fichier de consignes que tu lis');
  });

  it('reads the Markdown of the guides', () => {
    expect(anchor('Où il marche ?')).toBe('ou-il-marche');
    expect(parseMarkdown('# T\n\n- a\n- b\n\n| x | y |\n| :-- | --: |\n| 1 | 2 |\n\n```ts\nif (a) {\n\n}\n```')).toEqual([
      { kind: 'title', text: 'T' },
      { kind: 'list', ordered: false, items: ['a', 'b'] },
      { kind: 'table', head: ['x', 'y'], rows: [['1', '2']], right: [false, true] },
      { kind: 'code', language: 'ts', code: 'if (a) {\n\n}' },
    ]);
  });
});
