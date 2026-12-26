import { inLang, type Lang } from '@/langue';

/** The address decides: `/carte` is in English, `/fr/carte` in French. Changing language loads the other page. */
export const LANG: Lang = /^\/fr(\/|$)/.test(globalThis.location?.pathname ?? '') ? 'fr' : 'en';

/** The page of the application in a language, and in the current one. */
export const pageIn = (lang: Lang) => inLang(lang, '/carte');
export const PAGE = pageIn(LANG);

/** A text of the application, in both languages side by side. */
export const tr = <T>(en: T, fr: T): T => (LANG === 'fr' ? fr : en);
