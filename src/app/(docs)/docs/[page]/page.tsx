import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { APIS, FAMILIES } from '@/docs/apis';
import { ApiPage } from '@/docs/ApiPage';
import { GuidePage } from '@/docs/GuidePage';
import { GUIDES } from '@/docs/pages';

type Props = { params: Promise<{ page: string }> };

export const generateStaticParams = () => [...GUIDES, ...APIS].map(({ slug }) => ({ page: slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await params;
  const api = APIS.find(({ slug }) => slug === page);
  return { title: api?.name ?? GUIDES.find(({ slug }) => slug === page)?.name, description: api?.lead };
}

export default async function DocsPage({ params }: Props) {
  const { page } = await params;
  const family = FAMILIES.find(({ apis }) => apis.some(({ slug }) => slug === page));
  if (family) return <ApiPage api={family.apis.find(({ slug }) => slug === page)!} family={family.name} />;
  if (!GUIDES.some(({ slug }) => slug === page)) notFound();
  return <GuidePage source={readFileSync(join(process.cwd(), 'src/docs/guides', `${page}.md`), 'utf8')} />;
}
