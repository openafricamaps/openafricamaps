export type Lang = 'en' | 'fr';

const KEY = 'oam.admin.lang';

function firstLang(): Lang {
  try {
    const kept = localStorage.getItem(KEY);
    if (kept === 'en' || kept === 'fr') return kept;
  } catch {
    // Storage refused: the language of the browser applies.
  }
  return globalThis.navigator?.language?.startsWith('fr') ? 'fr' : 'en';
}

/** Fixed for the life of the page: changing it loads the page again. */
export const LANG: Lang = firstLang();

export function changeLang(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    return;
  }
  location.reload();
}

/** A text in both languages, side by side. */
export const tr = <T>(en: T, fr: T): T => (LANG === 'fr' ? fr : en);
