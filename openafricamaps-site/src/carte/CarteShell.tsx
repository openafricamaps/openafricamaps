import type { Metadata, Viewport } from 'next';
import '@fontsource/readex-pro/600.css';
import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/600.css';
import './styles.css';
import type { Lang } from '@/langue';
import { SITE } from '@/site';
import { titleOf } from './pages';

const TEXTS: Record<Lang, { description: string; manifest: string }> = {
  en: { description: 'Maps, addresses, routes and rounds with OpenAfricaMaps.', manifest: '/site.webmanifest' },
  fr: { description: 'Cartes, adresses, trajets et tournées avec OpenAfricaMaps.', manifest: '/site.fr.webmanifest' },
};

export const carteMetadata = (lang: Lang): Metadata => ({
  metadataBase: new URL(SITE),
  title: titleOf('explorer', lang),
  description: TEXTS[lang].description,
  icons: { icon: '/favicon.svg', apple: '/apple-touch-icon.png' },
  manifest: TEXTS[lang].manifest,
});

export const viewport: Viewport = { themeColor: '#FBF5F4', viewportFit: 'cover' };

export function CarteShell({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return (
    <html lang={lang} suppressHydrationWarning>
      <body>
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
