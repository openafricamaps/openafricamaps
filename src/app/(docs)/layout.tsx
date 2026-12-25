import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import '@fontsource/readex-pro/600.css';
import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-code/400.css';
import '@/docs/docs.css';
import { Logo } from '@/accueil/Logo';
import { Menu } from '@/docs/Menu';
import { MENU } from '@/docs/pages';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:5190'),
  title: { default: 'Documentation | OpenAfricaMaps', template: '%s | OpenAfricaMaps' },
  description: 'Maps, Routes, Places, Regions : chaque API d’OpenAfricaMaps, avec ses paramètres, des exemples en JavaScript, Flutter et curl, et de vraies réponses.',
  icons: { icon: '/favicon.svg', apple: '/apple-touch-icon.png' },
};

export const viewport: Viewport = { themeColor: '#FBF5F4', colorScheme: 'light' };

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <a className="skip" href="#contenu">Aller au contenu</a>
        <header className="top">
          <Link href="/" className="brand" aria-label="OpenAfricaMaps, page d’accueil"><Logo size={28} /><span>OpenAfricaMaps</span></Link>
          <Link href="/docs">Documentation</Link>
          <a href="/carte" className="button">Essayer<span className="wide">&nbsp;la carte</span></a>
        </header>
        <div className="frame">
          <Menu menu={MENU} />
          <main id="contenu" tabIndex={-1}>{children}</main>
        </div>
      </body>
    </html>
  );
}
