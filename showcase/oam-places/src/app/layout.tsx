import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Connection } from '@/components/site/connection';
import { ToastRegion } from '@/components/keyframery/toast';
import { city, env } from '@/lib/env';
import { THEME_COOKIE, isTheme } from '@/lib/theme';
import './globals.css';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  const { name } = city();
  const description = `Restaurants, pharmacies, santé, banques et commerces de ${name} : l’adresse par quartier et repère, les horaires, l’itinéraire à moto.`;
  return {
    metadataBase: new URL(env().APP_URL),
    title: { default: `${name}, quartier par quartier · OAM-Places`, template: '%s · OAM-Places' },
    description,
    applicationName: 'OAM-Places',
    openGraph: { type: 'website', locale: 'fr_FR', siteName: 'OAM-Places', description },
    twitter: { card: 'summary_large_image' },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const saved = (await cookies()).get(THEME_COOKIE)?.value;
  return (
    <html lang="fr" data-motion="subtle" data-theme={isTheme(saved) ? saved : 'light'}>
      <body>
        <a
          href="#contenu"
          className="fixed top-2 left-2 z-[60] -translate-y-24 rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground focus:translate-y-0"
        >
          Aller au contenu
        </a>
        {children}
        <Connection />
        <ToastRegion aria-label="Messages" />
      </body>
    </html>
  );
}
