import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Lang } from '../langue';
import { inLang } from '../langue';
import { COSTS, type Endpoint, exampleUrl, type Param } from './apis';
import { inFrench } from './apis.fr';
import { EXAMPLES } from './more-examples';
import { type Language, LANGUAGES } from './languages';
import type { Found, Kind } from './look';
import { parseMarkdown } from './markdown';
import { apisIn, docsHref, familiesIn, isSdkPage, sdkLinks, WRITTEN } from './pages';
import saved from './reponses.json';
import { DOCS } from './texts';

const ANSWERS = saved.answers as Record<Lang, Record<string, unknown>>;

export const guideSource = (lang: Lang, slug: string) => readFileSync(join(process.cwd(), 'src/docs/guides', lang, `${slug}.md`), 'utf8').replaceAll('\r', '');

/** JSON where a position or a pair stays on one line. */
export function json(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(/\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]/g, (_, numbers: string) => `[${numbers.replace(/\s+/g, ' ')}]`);
}

export const answerOf = (lang: Lang, id: string) => json(ANSWERS[lang][id]);
export const triedUrl = (endpoint: Endpoint) => process.env.NEXT_PUBLIC_OAM_URL + exampleUrl(endpoint, saved.ids);

export function curl(lang: Lang, endpoint: Endpoint): string {
  const { host, file, other } = DOCS[lang].api;
  const lines = ['curl -H "Authorization: Bearer $OAM_KEY"'];
  if (endpoint.example.body) lines.push('  -H "Content-Type: application/json"', `  -d '${json(endpoint.example.body)}'`);
  if (endpoint.file) lines.push(`  -o ${endpoint.file === 'image' ? file : other}`);
  return [...lines, `  "${host}${exampleUrl(endpoint, saved.ids)}"`].join(' \\\n');
}

/** Links that work outside the site, in the right language. */
const absolute = (lang: Lang, site: string, text: string) => text.replace(/\]\((\/[^)]*)\)/g, (_, path: string) => `](${site}${path.startsWith('/docs') ? inLang(lang, path) : path})`);

/** The code of this endpoint in each language. React Native takes the JavaScript one, unless it has its own. */
export function examplesOf(lang: Lang, endpoint: Endpoint): Record<Language, string> {
  const { id, js, dart } = endpoint;
  const more = lang === 'fr' ? inFrench(EXAMPLES[id]) : EXAMPLES[id];
  return { native: js, ...more, js, dart, curl: curl(lang, endpoint) };
}

function endpointMarkdown(lang: Lang, endpoint: Endpoint): string {
  const { id, title, method, path, text, params = [], body, fields, file } = endpoint;
  const t = DOCS[lang].api;
  const codes = examplesOf(lang, endpoint);
  const list = (name: string, items: Param[]) => (items.length ? [`### ${name}`, items.map((item) => `- \`${item.name}\` (${item.type}${item.required ? `, ${t.required}` : ''}): ${item.text}`).join('\n')] : []);
  return [
    `## ${title}`, `\`${method} ${path}\``, text, `${t.cost(COSTS[id] ?? 1)}.`,
    ...list(t.params, params), ...list(t.body, body ?? []),
    ...(fields ? [`### ${t.fields}`, fields.map(([name, what]) => `- \`${name}\`: ${what}`).join('\n')] : []),
    ...LANGUAGES.filter(({ id: language }) => language !== 'native' || codes.native !== codes.js).flatMap(({ id: language, label, fence }) => [`### ${t.example(language === 'js' && codes.native === codes.js ? 'JavaScript, React Native' : label)}`, `\`\`\`${fence}\n${codes[language]}\n\`\`\``]),
    `### ${t.answer}`, file === 'image' ? t.picture : (file ?? `\`\`\`json\n${answerOf(lang, id)}\n\`\`\``),
  ].join('\n\n');
}

/** The links of an SDK are not in its Markdown file: they come after its first sentence. */
const withLinks = (lang: Lang, slug: string) => guideSource(lang, slug).replace(/^> .+$/m, (lead) => `${lead}\n\n${sdkLinks(slug).map(({ kind, href }) => `- [${DOCS[lang].sdks.links[kind]}](${href})`).join('\n')}`);

/** A page of the documentation as Markdown, or null when there is none. */
export function pageMarkdown(lang: Lang, slug: string, site: string): string | null {
  if (WRITTEN.some((guide) => guide.slug[lang] === slug)) return absolute(lang, site, isSdkPage(slug) ? withLinks(lang, slug) : guideSource(lang, slug));
  const api = apisIn(lang).find((item) => item.slug === slug);
  if (!api) return null;
  const parts = [`# OpenAfricaMaps ${api.name}`, `> ${api.lead}`, api.uses.map((use) => `- ${use}`).join('\n'), DOCS[lang].api.right(api.right), ...(api.notes ?? []), ...api.endpoints.map((endpoint) => endpointMarkdown(lang, endpoint))];
  return `${absolute(lang, site, parts.join('\n\n'))}\n`;
}

/** `/llms.txt`: what the platform is, and where each page is. */
export function llmsIndex(lang: Lang, site: string): string {
  const { home } = DOCS[lang];
  const line = (slug: string, name: string, text: string) => `- [${name}](${site}${docsHref(lang, slug)}.md): ${text}`;
  return [
    '# OpenAfricaMaps', `> ${home.lead}`,
    '## Guides', WRITTEN.map(({ slug, name, text }) => line(slug[lang], name[lang], text[lang])).join('\n'),
    ...familiesIn(lang).flatMap(({ name, apis }) => [`## ${name}`, apis.map((api) => line(api.slug, api.name, api.lead)).join('\n')]),
  ].join('\n\n') + '\n';
}

export const llmsFull = (lang: Lang, site: string) => [...WRITTEN.map(({ slug }) => slug[lang]), ...apisIn(lang).map(({ slug }) => slug)].map((slug) => pageMarkdown(lang, slug, site)).join('\n---\n\n');

/** Everything the search knows: the pages, the endpoints, their fields, the guides, the errors, the map. */
export function searchIndex(lang: Lang): Found[] {
  const plain = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`*]/g, '');
  const found: Found[] = [];
  const add = (kind: Kind, href: string, title: string, page: string, text: string) => found.push({ kind, href, title: plain(title), page, text: plain(text) });

  for (const { slug, name, text } of WRITTEN) add('page', docsHref(lang, slug[lang]), name[lang], 'Guides', text[lang]);
  for (const { name, apis } of familiesIn(lang)) {
    for (const api of apis) {
      const page = docsHref(lang, api.slug);
      add('page', page, api.name, name, `${api.lead} ${api.uses.join('. ')}. ${(api.notes ?? []).join(' ')}`);
      for (const { id, title, method, path, text, params = [], body = [], fields = [] } of api.endpoints) {
        add('endpoint', `${page}#${id}`, title, api.name, `${method} ${path} ${text}`);
        for (const param of [...params, ...body]) add('field', `${page}#${id}`, param.name, `${api.name}, ${title}`, param.text);
        for (const [field, what] of fields) add('field', `${page}#${id}`, field, `${api.name}, ${title}`, what);
      }
    }
  }
  for (const { slug, name } of WRITTEN) {
    let at = { id: '', title: '' };
    const texts = new Map<string, { title: string; words: string[] }>();
    for (const block of parseMarkdown(guideSource(lang, slug[lang]))) {
      if (block.kind === 'heading') {
        at = { id: block.id, title: block.text };
        texts.set(at.id, { title: at.title, words: [] });
      } else if (at.id) {
        const words = texts.get(at.id)!.words;
        if (block.kind === 'text') words.push(block.text);
        else if (block.kind === 'list') words.push(...block.items);
        else if (block.kind === 'table') {
          for (const row of block.rows) {
            const code = /^`([A-Z_]{6,})`$/.exec(row[1] ?? '');
            if (code) add('error', `${docsHref(lang, slug[lang])}#${at.id}`, code[1], `HTTP ${row[0]}`, `${row[2]}. ${row[3]}`);
            else words.push(row.join(' '));
          }
        }
      }
    }
    for (const [id, { title, words }] of texts) add('guide', `${docsHref(lang, slug[lang])}#${id}`, title, name[lang], words.join(' '));
  }
  for (const [href, title, text] of ELSEWHERE[lang]) add('site', href, title, 'OpenAfricaMaps', text);
  return found;
}

/** What is outside the documentation: the screens of the map and the home page. */
const ELSEWHERE: Record<Lang, Array<[href: string, title: string, text: string]>> = {
  en: [
    ['/carte#/explorer', 'Search on the map', 'Find a place, a neighborhood, a landmark'], ['/carte#/trajet', 'Draw a route on the map', 'Directions by motorcycle or car, with guidance'],
    ['/carte#/tournee', 'Organize a round on the map', 'Best order for several stops'], ['/carte#/zones', 'Reachable areas on the map', 'Isochrone in 5, 10 or 15 minutes'],
    ['/carte#/hors-ligne', 'Offline map', 'Download a city'], ['/#status', 'Where things stand', 'What works, what is missing'], ['/#feedback', 'Give your opinion', 'Report a problem, ask for a country'],
  ],
  fr: [
    ['/fr/carte#/explorer', 'Chercher sur la carte', 'Un lieu, un quartier, un repère'], ['/fr/carte#/trajet', 'Tracer un trajet sur la carte', 'À moto ou en voiture, avec le guidage'],
    ['/fr/carte#/tournee', 'Organiser une tournée sur la carte', 'Le meilleur ordre pour plusieurs arrêts'], ['/fr/carte#/zones', 'Zones atteignables sur la carte', 'En 5, 10 ou 15 minutes'],
    ['/fr/carte#/hors-ligne', 'Carte hors ligne', 'Télécharger une ville'], ['/fr#status', 'Où on en est', 'Ce qui marche, ce qui manque'], ['/fr#feedback', 'Donner votre avis', 'Signaler un problème, demander un pays'],
  ],
};
