import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APIS, FAMILIES } from '../src/docs/apis';
import { anchor, parseMarkdown } from '../src/docs/markdown';
import { GUIDES } from '../src/docs/pages';
import saved from '../src/docs/reponses.json';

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
    expect(id in saved.answers).toBe(!file);
  });

  it('gives each endpoint its own anchor', () => {
    expect(new Set(endpoints.map(({ id }) => id)).size).toBe(endpoints.length);
  });

  it('has only links that lead somewhere', () => {
    const files = readdirSync('src/docs/guides');
    expect(files.sort()).toEqual(GUIDES.map(({ slug }) => `${slug}.md`).sort());
    const texts = [readFileSync('src/docs/apis.ts', 'utf8'), ...files.map((file) => readFileSync(`src/docs/guides/${file}`, 'utf8'))];
    const anchors = new Map([
      ...APIS.map(({ slug, endpoints }) => [slug, endpoints.map(({ id }) => id)] as const),
      ...GUIDES.map(({ slug }) => [slug, parseMarkdown(readFileSync(`src/docs/guides/${slug}.md`, 'utf8')).flatMap((block) => (block.kind === 'heading' ? [block.id] : []))] as const),
    ]);
    for (const [, page, part] of texts.flatMap((text) => [...text.matchAll(/\]\(\/docs\/([\w-]+)(?:#([\w-]+))?\)/g)])) {
      expect(anchors.has(page), page).toBe(true);
      if (part) expect(anchors.get(page), `${page}#${part}`).toContain(part);
    }
    expect(existsSync('public/docs/image-de-carte.webp')).toBe(true);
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
