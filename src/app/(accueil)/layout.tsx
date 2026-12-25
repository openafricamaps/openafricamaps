import type { Metadata, Viewport } from 'next';
import '@fontsource/readex-pro/600.css';
import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-code/400.css';
import '@/accueil/accueil.css';

const DESCRIPTION = 'Chercher, se repérer, guider, organiser une tournée : tout ce qu’il faut pour construire vos applications, sur votre propre serveur.';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'http://localhost:5190'),
  title: 'OpenAfricaMaps | La plateforme de cartes de l’Afrique',
  description: DESCRIPTION,
  icons: { icon: '/favicon.svg', apple: '/apple-touch-icon.png' },
  openGraph: { title: 'OpenAfricaMaps', description: DESCRIPTION, locale: 'fr_FR', type: 'website', images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'OpenAfricaMaps' }] },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#16110F', colorScheme: 'light' };

export default function AccueilLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
