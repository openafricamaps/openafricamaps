import type { Viewport } from 'next';
import { homeMetadata, HomeShell } from '@/accueil/HomePage';

export const metadata = homeMetadata('en');
export const viewport: Viewport = { themeColor: '#16110F', colorScheme: 'light' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <HomeShell lang="en">{children}</HomeShell>;
}
