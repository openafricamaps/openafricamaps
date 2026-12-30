'use client';

import { Menu as MenuIcon } from 'lucide-react';
import { useRef } from 'react';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/keyframery/menu';
import { REPOSITORY } from '@/docs/addresses';
import { GitHubMark } from '@/GitHubMark';
import { inLang, type Lang } from '@/langue';
import { LanguageMenu } from '@/LanguageMenu';
import { linkIn } from './links';
import { Logo } from './Logo';
import { ScrollTrigger, useGSAP } from './motion';
import type { HomeTexts } from './texts';

/** `home`: the address of the home page, on the other pages. */
export function Header({ lang, t, home = '' }: { lang: Lang; t: HomeTexts['header']; home?: string }) {
  const root = useRef<HTMLElement>(null);
  const links = t.links.map(([href, label]) => ({ href: linkIn(lang, href, home), label }));
  useGSAP(() => {
    // The bar takes the colours of what is under it.
    for (const section of document.querySelectorAll<HTMLElement>('[data-tone]')) {
      ScrollTrigger.create({
        trigger: section, start: 'top 32px', end: 'bottom 32px',
        onToggle: ({ isActive }) => { if (isActive) root.current!.dataset.over = section.dataset.tone; },
      });
    }
    ScrollTrigger.create({ start: 'top top', end: 'max', onUpdate: ({ direction, scroll }) => {
      root.current?.classList.toggle('is-away', direction === 1 && scroll() > window.innerHeight);
      root.current?.classList.toggle('is-top', scroll() < 40);
    } });
  });
  return (
    <header ref={root} className="bar is-top" data-over="night">
      <a className="skip" href={home ? '#content' : '#power'}>{t.skip}</a>
      <a href={home || '#content'} className="brand" aria-label={t.brand}><Logo size={26} /><span>OpenAfricaMaps</span></a>
      <nav aria-label={t.menu}>{links.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}</nav>
      <div className="bar-end">
        <LanguageMenu lang={lang} label={t.language} />
        <a href={REPOSITORY} className="bar-code" aria-label={t.code} title={t.code}><GitHubMark /></a>
        <a href={inLang(lang, '/carte')} className="button button-small">{t.try}</a>
        <Menu>
          <MenuTrigger className="bar-menu" aria-label={t.open}><MenuIcon aria-hidden /></MenuTrigger>
          <MenuContent align="end" className="min-w-52">
            {links.map(({ href, label }) => <MenuItem key={href} value={href} className="h-11 text-[15px]" render={<a href={href} />}>{label}</MenuItem>)}
            <MenuItem value="code" className="h-11 text-[15px]" render={<a href={REPOSITORY} />}>{t.code}</MenuItem>
            <MenuSeparator />
            <MenuItem value="map" className="h-11 text-[15px]" render={<a href={inLang(lang, '/carte')} />}>{t.try}</MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </header>
  );
}
