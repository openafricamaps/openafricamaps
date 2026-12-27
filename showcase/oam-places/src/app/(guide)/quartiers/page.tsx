import type { Metadata } from 'next';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { LocalityIndex } from '@/components/site/locality-index';
import { ServiceDown } from '@/components/site/service-down';
import { city } from '@/lib/env';
import { localities } from '@/server/guide-index';

export function generateMetadata(): Metadata {
  const { name } = city();
  return {
    title: `Index des quartiers de ${name}`,
    description: `Tous les quartiers de ${name} et le nombre de lieux du guide dans chacun.`,
    alternates: { canonical: '/quartiers' },
  };
}

export default async function LocalitiesPage() {
  const entries = await localities();
  if (entries.length === 0) {
    return (
      <>
        <Header />
        <ServiceDown what="L’index des quartiers n’est pas encore compté. Il le sera dès que le service répondra." />
      </>
    );
  }
  return (
    <>
      <Header />
      <main id="contenu" className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <h1 className="title text-[clamp(2.25rem,5vw,3.75rem)]">Index des quartiers</h1>
        <LocalityIndex entries={entries} />
      </main>
      <Footer />
    </>
  );
}
