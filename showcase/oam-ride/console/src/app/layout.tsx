import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import type { Metadata, Viewport } from 'next';
import { ThemeProvider } from 'next-themes';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Le central — OAM-Ride', template: '%s — OAM-Ride' },
  description: 'La console d’administration d’OAM-Ride, courses en taxi et moto-taxi à Bamako.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#15171C' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="fr" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" disableTransitionOnChange nonce={nonce}>
          {children}
          <Toaster
            position="bottom-right"
            toastOptions={{
              classNames: {
                toast: '!bg-board !text-board-foreground !border-board-line !rounded-lg !font-sans !text-sm',
                description: '!text-board-muted',
              },
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
