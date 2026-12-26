import { DocsShell, docsMetadata } from '@/docs/DocsShell';

export { viewport } from '@/docs/DocsShell';
export const metadata = docsMetadata('fr');

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsShell lang="fr">{children}</DocsShell>;
}
