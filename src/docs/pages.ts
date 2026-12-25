import type { Lang } from '../langue';
import { docsHref, GUIDES } from './addresses';
import { APIS, FAMILIES, type Family } from './apis';
import { inFrench } from './apis.fr';

export { docsHref, GUIDES, twin } from './addresses';
export type IconName = 'guides' | 'maps' | 'routes' | 'places' | 'regions';

const FRENCH = inFrench(FAMILIES);

export const familiesIn = (lang: Lang): Family[] => (lang === 'en' ? FAMILIES : FRENCH);
export const apisIn = (lang: Lang) => familiesIn(lang).flatMap(({ apis }) => apis);

/** Every page of the documentation, in this language. */
export const slugsIn = (lang: Lang) => [...GUIDES.map(({ slug }) => slug[lang]), ...APIS.map(({ slug }) => slug)];

export interface MenuGroup { id: IconName; title: string; entries: Array<{ href: string; name: string }> }

/** The menu: the guides, then the four families. */
export const menuIn = (lang: Lang): MenuGroup[] => [
  { id: 'guides', title: 'Guides', entries: GUIDES.map(({ slug, name }) => ({ href: docsHref(lang, slug[lang]), name: name[lang] })) },
  ...familiesIn(lang).map(({ id, name, apis }) => ({ id: id as IconName, title: name, entries: apis.map((api) => ({ href: docsHref(lang, api.slug), name: api.name })) })),
];
