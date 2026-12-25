import { FAMILIES } from './apis';

export const GUIDES = [
  { slug: 'demarrer', name: 'Démarrer' },
  { slug: 'cles-erreurs-limites', name: 'Clés, erreurs et limites' },
  { slug: 'javascript', name: 'SDK for JavaScript' },
  { slug: 'flutter', name: 'SDK for Flutter' },
  { slug: 'hors-ligne', name: 'Travailler sans réseau' },
  { slug: 'migrer', name: 'Venir de Google Maps ou Mapbox' },
];

export interface Entry { href: string; name: string; words: string; parts?: Entry[] }

/** The menu: the guides, then the four families, with every endpoint to search. */
export const MENU: Array<{ title: string; entries: Entry[] }> = [
  { title: 'Guides', entries: GUIDES.map(({ slug, name }) => ({ href: `/docs/${slug}`, name, words: name })) },
  ...FAMILIES.map(({ name, apis }) => ({
    title: name,
    entries: apis.map((api) => ({
      href: `/docs/${api.slug}`,
      name: api.name,
      words: `${api.name} ${api.lead}`,
      parts: api.endpoints.map(({ id, title, path, text }) => ({ href: `/docs/${api.slug}#${id}`, name: title, words: `${title} ${path} ${text}` })),
    })),
  })),
];
