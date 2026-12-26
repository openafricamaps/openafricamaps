import { DocsHome } from '@/docs/DocsHome';
import { alternates } from '@/docs/DocsPage';

export const metadata = { alternates: alternates('fr') };

export default function Page() {
  return <DocsHome lang="fr" />;
}
