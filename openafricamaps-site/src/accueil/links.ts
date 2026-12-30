import { inLang, type Lang } from '../langue';

/** A link of the header or the footer: a part of the home page (`#power`) or a page, in this language. */
export const linkIn = (lang: Lang, href: string, home = '') => (href.startsWith('#') ? home + href : /^\/(docs|brand)(?=\/|$)/.test(href) ? inLang(lang, href) : href);
