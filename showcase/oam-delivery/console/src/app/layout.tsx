import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { ThemeProvider } from 'next-themes';
import { Toaster } from 'sonner';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'OAM-Delivery', template: '%s · OAM-Delivery' },
  description: 'La console des commerçants et de l’équipe d’OAM-Delivery.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf2e8' },
    { media: '(prefers-color-scheme: dark)', color: '#1a0911' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="fr" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" disableTransitionOnChange nonce={nonce}>
          <a
            href="#contenu"
            className="bg-card text-foreground focus:ring-ring sr-only z-50 rounded-lg px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-2"
          >
            Aller au contenu
          </a>
          {children}
          <Toaster
            position="bottom-center"
            duration={3000}
            toastOptions={{
              style: {
                background: 'var(--plate)',
                color: 'var(--plate-foreground)',
                border: '0',
                borderRadius: '10px',
                fontFamily: 'inherit',
                fontWeight: 600,
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
