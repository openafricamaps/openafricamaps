'use client';

import { BookOpen, Compass, Layers, MapPin, PanelLeftClose, PanelLeftOpen, Route, Shapes, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Logo } from '@/accueil/Logo';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/keyframery/collapsible';
import { Sidebar, SidebarContent, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/keyframery/sidebar';
import { GitHubMark } from '@/GitHubMark';
import { inLang, type Lang } from '@/langue';
import { LanguageMenu } from '@/LanguageMenu';
import { docsHref, REPOSITORY } from './addresses';
import type { IconName, MenuGroup } from './pages';
import { SearchDialog } from './SearchDialog';
import type { DocsTexts } from './texts';
import { ThemeMenu } from './ThemeMenu';

type Texts = Pick<DocsTexts, 'brand' | 'nav' | 'tryMap' | 'banner' | 'bannerLink' | 'menu' | 'search' | 'language' | 'theme' | 'sdks'>;

export const ICONS: Record<IconName, typeof MapPin> = { guides: BookOpen, maps: Layers, routes: Route, places: MapPin, regions: Shapes };

const KEY = 'oam.docs.menu';
const CHANGED = 'oam-docs-menu';
const follow = (changed: () => void) => {
  window.addEventListener(CHANGED, changed);
  return () => window.removeEventListener(CHANGED, changed);
};
const isClosed = () => document.documentElement.dataset.menu === 'closed';
const setClosed = (closed: boolean) => {
  document.documentElement.dataset.menu = closed ? 'closed' : 'open';
  try { localStorage.setItem(KEY, closed ? 'closed' : 'open'); } catch { /* Private window: only this page remembers. */ }
  window.dispatchEvent(new Event(CHANGED));
};

/** The bar, the menu that opens and closes, and the page beside it. */
export function Frame({ lang, menu, t, home, children }: { lang: Lang; menu: MenuGroup[]; t: Texts; home: string; children: React.ReactNode }) {
  const closed = useSyncExternalStore(follow, isClosed, () => false);
  return (
    <SidebarProvider className="docs-shell block" mobileBreakpoint={900} collapsed={closed} onCollapsedChange={setClosed}>
      <header className="top">
        <MenuToggle t={t.menu} />
        <a href={home} className="brand" aria-label={t.brand}><Logo size={24} /><span>OpenAfricaMaps</span></a>
        <nav className="top-links" aria-label={t.nav.label}>
          <Link href={docsHref(lang)}>{t.nav.docs}</Link>
          <Link href={docsHref(lang, lang === 'en' ? 'get-started' : 'demarrer')}>{t.nav.guides}</Link>
          <Link href={docsHref(lang, 'sdks')}>{t.nav.sdks}</Link>
        </nav>
        <SearchDialog lang={lang} t={t.search} />
        <LanguageMenu lang={lang} label={t.language} />
        <a href={REPOSITORY} className="top-code" aria-label={t.sdks.links.code} title={t.sdks.links.code}><GitHubMark /></a>
        <ThemeMenu t={t.theme} />
        <a href={inLang(lang, '/carte')} className="button">{t.tryMap}</a>
      </header>
      <p className="banner"><Compass size={15} aria-hidden /><span>{t.banner} <Link href={`${docsHref(lang)}#agents`}>{t.bannerLink}</Link></span></p>
      <div className="frame">
        <Sidebar className="docs-menu" aria-label={t.menu.label}>
          <DocsMenu lang={lang} menu={menu} t={t.menu} />
        </Sidebar>
        <div className="page">{children}</div>
      </div>
    </SidebarProvider>
  );
}

function MenuToggle({ t }: { t: DocsTexts['menu'] }) {
  const { collapsed, isMobile, openMobile } = useSidebar();
  const open = isMobile ? openMobile : !collapsed;
  const Icon = isMobile && open ? X : open ? PanelLeftClose : PanelLeftOpen;
  return <SidebarTrigger className="menu-toggle" aria-label={open ? t.close : t.open} title={open ? t.close : t.open}><Icon aria-hidden /></SidebarTrigger>;
}

function DocsMenu({ lang, menu, t }: { lang: Lang; menu: MenuGroup[]; t: DocsTexts['menu'] }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // A page far down the menu: the menu opens on it.
  useEffect(() => {
    const box = nav.current?.closest<HTMLElement>('.menu-body');
    const entry = nav.current?.querySelector('[data-active]');
    if (!box || !entry) return;
    const [seen, wanted] = [box.getBoundingClientRect(), entry.getBoundingClientRect()];
    if (wanted.bottom > seen.bottom - 60 || wanted.top < seen.top) box.scrollTop += wanted.top - seen.top - seen.height / 3;
  }, [path]);
  return (
    <SidebarContent className="menu-body">
      <nav ref={nav} aria-label={t.label}>
        <SidebarMenu>
          <SidebarMenuItem><MenuLink href={docsHref(lang)} path={path}><Compass aria-hidden />{t.home}</MenuLink></SidebarMenuItem>
        </SidebarMenu>
        {menu.map(({ id, title, entries }) => {
          const Icon = ICONS[id];
          return (
            <Collapsible key={id} defaultOpen className="menu-group">
              <CollapsibleTrigger className="menu-title"><Icon size={16} aria-hidden />{title}</CollapsibleTrigger>
              <CollapsiblePanel>
                <SidebarMenu className="menu-items">
                  {entries.map(({ href, name, tabs }) => <SidebarMenuItem key={href}><MenuLink href={href} path={path} active={tabs?.some((tab) => tab.href === path)}>{name}</MenuLink></SidebarMenuItem>)}
                </SidebarMenu>
              </CollapsiblePanel>
            </Collapsible>
          );
        })}
      </nav>
    </SidebarContent>
  );
}

const MenuLink = ({ href, path, active = false, children }: { href: string; path: string; active?: boolean; children: React.ReactNode }) => (
  <SidebarMenuButton href={href} isActive={active || href === path} render={<Link href={href} />}>{children}</SidebarMenuButton>
);
