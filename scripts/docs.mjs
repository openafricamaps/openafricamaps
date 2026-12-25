/**
 * Sends every example of the documentation to a running service that holds Mali
 * and the "bamako" offline pack, and keeps the answers, shortened, for the pages,
 * in English and in French.
 * It stops on the first example that fails.
 *
 *     node scripts/docs.mjs http://localhost:3005
 */
import { writeFile } from 'node:fs/promises';
import { OamClient } from '@openafricamaps/sdk';
import { inFrench } from '../src/docs/apis.fr.ts';
import { APIS, exampleUrl } from '../src/docs/apis.ts';

const SERVICE = (process.argv[2] ?? 'http://localhost:3005').replace(/\/+$/, '');
/** What the pages show, in each language. */
const TEXTS = {
  en: { host: 'https://maps.example.org', more: (count) => `… ${count} more`, tags: (count) => `${count} OpenStreetMap tags` },
  fr: { host: 'https://cartes.exemple.org', more: (count) => `… ${count} de plus`, tags: (count) => `${count} étiquettes OpenStreetMap` },
};
const oam = new OamClient({ baseUrl: `${SERVICE}/v1` });

const [place] = (await oam.places({ category: 'pharmacie', near: [12.6392, -8.0028], limit: 1 })).data;
const [region] = (await oam.areas('ml', { level: 1, q: 'kayes' })).data;
const [area] = (await oam.areas('ml', { parent: region.id, limit: 1 })).data;
const ids = { place: place.id, area: area.id };

/** Keeps the start of long lists, and says how much was cut. */
function shorten(value, lang, key = '') {
  if (typeof value === 'string') return value.replaceAll(SERVICE, TEXTS[lang].host);
  if (Array.isArray(value)) {
    const keep = ['parts', 'stops'].includes(key) || (typeof value[0] === 'number' && value.length <= 4) ? 4 : 2;
    const kept = value.slice(0, keep).map((item) => shorten(item, lang, key));
    return value.length > keep ? [...kept, TEXTS[lang].more(value.length - keep)] : kept;
  }
  if (value === null || typeof value !== 'object') return value;
  const entries = Object.entries(value).map(([name, item]) => [name, shorten(item, lang, name)]);
  // The tags of a place repeat what the other fields say.
  return Object.fromEntries(entries.map(([name, item]) => (name === 'tags' && Object.keys(item).length > 2 ? [name, { '…': TEXTS[lang].tags(Object.keys(item).length) }] : [name, item])));
}

const answers = { en: {}, fr: {} };
for (const [lang, apis] of [['en', APIS], ['fr', inFrench(APIS)]]) for (const endpoint of apis.flatMap(({ endpoints }) => endpoints)) {
  const { id, method, example, file, js } = endpoint;
  const url = exampleUrl(endpoint, ids);
  const started = performance.now();
  const answer = await fetch(SERVICE + url, {
    method,
    headers: { ...(example.body ? { 'content-type': 'application/json' } : {}), ...(id === 'archive' ? { range: 'bytes=0-99' } : {}) },
    body: example.body ? JSON.stringify(example.body) : undefined,
  });
  if (!answer.ok) throw new Error(`${id}: ${answer.status} ${await answer.text()}`);
  if (file) {
    if (file === 'image') await writeFile('public/docs/image-de-carte.webp', Buffer.from(await answer.arrayBuffer()));
    else await answer.body.cancel();
  } else {
    const { data, meta } = await answer.json();
    answers[lang][id] = Object.keys(meta).length > 0 ? { data: shorten(data, lang), meta: shorten(meta, lang) } : { data: shorten(data, lang) };
  }
  // The JavaScript example must work as it is written.
  if (!js.includes('import ')) await new Function('oam', 'id', 'console', `return (async () => { ${js}\n })()`)(oam, id === 'area' ? ids.area : ids.place, { log() {} });
  console.log(`${lang} ${id.padEnd(16)} ${answer.status} ${Math.round(performance.now() - started)} ms`);
}

// What the service declares, for the tests.
const { paths } = await (await fetch(`${SERVICE}/v1/docs-json`)).json();
const declared = Object.fromEntries(
  Object.entries(paths)
    .filter(([path]) => /^\/v1\/(maps|routes|places|regions)\b/.test(path))
    .flatMap(([path, methods]) => Object.entries(methods).map(([method, { tags, parameters = [] }]) => [`${method.toUpperCase()} ${path}`, { api: tags.at(-1), params: parameters.map(({ name }) => name).sort() }])),
);
const { families } = (await (await fetch(`${SERVICE}/v1`)).json()).data;
await writeFile('src/docs/reponses.json', `${JSON.stringify({ ids, answers, declared, families: families.map(({ name, apis }) => ({ name, apis: apis.map((api) => api.name) })) }, null, 1)}\n`);
console.log(Object.keys(declared).length, 'addresses declared');
