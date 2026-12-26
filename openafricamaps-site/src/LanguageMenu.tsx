'use client';

import { Check, ChevronDown, Languages } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuTrigger } from '@/components/keyframery/menu';
import { twin } from '@/docs/addresses';
import { inLang, type Lang, LANG_NAMES, LANGS } from '@/langue';

/** The same page in the other language, at the same place on the page. */
export function sameIn(to: Lang, from: Lang, path: string): string {
  const bare = from === 'en' ? path : path.replace(/^\/fr(?=\/|$)/, '') || '/';
  const [, page] = /^\/docs\/([\w-]+)$/.exec(bare) ?? [];
  return inLang(to, page ? `/docs/${twin(from, to, page)}` : bare);
}

export function LanguageMenu({ lang, label }: { lang: Lang; label: string }) {
  const path = usePathname();
  return (
    <Menu>
      <MenuTrigger className="language" aria-label={`${label}: ${LANG_NAMES[lang]}`}><Languages aria-hidden /><span>{lang.toUpperCase()}</span><ChevronDown aria-hidden /></MenuTrigger>
      <MenuContent align="end" className="min-w-40">
        {LANGS.map((to) => (
          <MenuItem key={to} value={to} lang={to} aria-current={to === lang ? 'true' : undefined} render={<a href={sameIn(to, lang, path)} hrefLang={to} onClick={(event) => { if (to === lang) event.preventDefault(); }} />}>
            <MenuItemIcon>{to === lang && <Check />}</MenuItemIcon>
            {LANG_NAMES[to]}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
