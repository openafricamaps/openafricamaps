import type { Metadata, Viewport } from 'next';
import '@fontsource/readex-pro/600.css';
import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-code/400.css';
import '@/styles/ui.css';
import './docs.css';
import { inLang, type Lang } from '@/langue';
import { SITE } from '@/site';
import { Footer } from './Footer';
import { Frame } from './Frame';
import { menuIn } from './pages';
import { DOCS } from './texts';
import { FIRST_THEME } from './theme';

export const docsMetadata = (lang: Lang): Metadata => ({
  metadataBase: new URL(SITE),
  title: { default: `${DOCS[lang].title} | OpenAfricaMaps`, template: '%s | OpenAfricaMaps' },
  description: DOCS[lang].description,
  icons: { icon: '/favicon.svg', apple: '/apple-touch-icon.png' },
});

export const viewport: Viewport = { colorScheme: 'light dark' };

/** Read before the first paint: a menu that was closed stays closed, without a jump. */
const REMEMBER = "try{if(localStorage.getItem('oam.docs.menu')==='closed')document.documentElement.dataset.menu='closed'}catch{}";

export function DocsShell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const { skip, brand, nav, tryMap, banner, bannerLink, menu, search, language, theme, sdks } = DOCS[lang];
  return (
    <html lang={lang} data-motion="subtle" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: FIRST_THEME + REMEMBER }} />
        <a className="skip" href="#content">{skip}</a>
        <Frame lang={lang} menu={menuIn(lang)} t={{ brand, nav, tryMap, banner, bannerLink, menu, search, language, theme, sdks }} home={inLang(lang, '/')}>
          <main id="content" tabIndex={-1}>{children}</main>
          <Footer lang={lang} />
        </Frame>
      </body>
    </html>
  );
}
