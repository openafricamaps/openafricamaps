import { DocsPage, type DocsProps, pageMetadata } from '@/docs/DocsPage';
import { slugsIn } from '@/docs/pages';

/** Every page is ready at build: nothing to stream while the address is read. */
export const instant = false;
export const generateStaticParams = () => slugsIn('fr').map((page) => ({ page }));
export const generateMetadata = async ({ params }: DocsProps) => pageMetadata('fr', (await params).page);

export default async function Page({ params }: DocsProps) {
  return <DocsPage lang="fr" slug={(await params).page} />;
}
