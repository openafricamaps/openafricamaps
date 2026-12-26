/** English is the language of the site; the French one lives under `/fr`. */
export const LANGS = ['en', 'fr'] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_NAMES: Record<Lang, string> = { en: 'English', fr: 'Français' };
export const LOCALES: Record<Lang, string> = { en: 'en-US', fr: 'fr-FR' };

export const isLang = (value: string): value is Lang => (LANGS as readonly string[]).includes(value);

/** An address of the site, in this language: `/docs/places`, `/fr/docs/places`. */
export const inLang = (lang: Lang, path: string) => (lang === 'en' ? path : path === '/' ? '/fr' : `/fr${path}`);
