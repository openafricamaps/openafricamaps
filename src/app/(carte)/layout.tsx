import type { Metadata, Viewport } from 'next';
import '@fontsource/readex-pro/600.css';
import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/600.css';
import '@/carte/styles.css';

export const metadata: Metadata = {
  title: 'La carte | OpenAfricaMaps',
  description: 'Cartes, adresses, trajets et tournées avec OpenAfricaMaps.',
  icons: { icon: '/favicon.svg', apple: '/apple-touch-icon.png' },
  manifest: '/site.webmanifest',
};

export const viewport: Viewport = { themeColor: '#FBF5F4', viewportFit: 'cover' };

export default function CarteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body>
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
