import { notFound } from 'next/navigation';
import { partsOf, screenMetadata, screenOf } from '@/carte/pages';

type Props = { params: Promise<{ part: string }> };

/** An unknown part answers 404 at once, instead of a page that says it later. */
export const ensureStatic = 'navigation';
export const generateStaticParams = () => partsOf('outils').map((part) => ({ part }));

export async function generateMetadata({ params }: Props) {
  const screen = screenOf(['outils', (await params).part]);
  return screen ? screenMetadata('en', screen) : {};
}

export default async function CartePage({ params }: Props) {
  if (!screenOf(['outils', (await params).part])) notFound();
  return null;
}
