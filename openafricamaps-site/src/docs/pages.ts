import type { Lang } from '../langue';
import { docsHref, GUIDES, SDKS, WRITTEN } from './addresses';
import { APIS, FAMILIES, type Family } from './apis';
import { inFrench } from './apis.fr';

export { docsHref, GUIDES, isSdkPage, SDKS, sdkLinks, twin, WRITTEN } from './addresses';
export type IconName = 'guides' | 'maps' | 'routes' | 'places' | 'regions';

const FRENCH = inFrench(FAMILIES);

export const familiesIn = (lang: Lang): Family[] => (lang === 'en' ? FAMILIES : FRENCH);
export const apisIn = (lang: Lang) => familiesIn(lang).flatMap(({ apis }) => apis);

/** Every page of the documentation, in this language. */
export const slugsIn = (lang: Lang) => [...WRITTEN.map(({ slug }) => slug[lang]), ...APIS.map(({ slug }) => slug)];

interface Entry { href: string; name: string }
/** `tabs`: the pages reached from the tabs of this one. */
export interface MenuGroup { id: IconName; title: string; entries: Array<Entry & { tabs?: Entry[] }> }

const entry = (lang: Lang, { slug, name }: (typeof WRITTEN)[number]): Entry => ({ href: docsHref(lang, slug[lang]), name: name[lang] });

/** The menu: the guides, then the four families. */
export const menuIn = (lang: Lang): MenuGroup[] => [
  { id: 'guides', title: 'Guides', entries: GUIDES.map((guide) => ({ ...entry(lang, guide), ...(guide.slug.en === 'sdks' && { tabs: SDKS.map((item) => entry(lang, item)) }) })) },
  ...familiesIn(lang).map(({ id, name, apis }) => ({ id: id as IconName, title: name, entries: apis.map((api) => ({ href: docsHref(lang, api.slug), name: api.name })) })),
];
