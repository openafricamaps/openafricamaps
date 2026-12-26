import { DocsHome } from '@/docs/DocsHome';
import { alternates } from '@/docs/DocsPage';

export const metadata = { alternates: alternates('en') };

export default function Page() {
  return <DocsHome lang="en" />;
}
