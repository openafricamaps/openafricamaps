import type { Metadata } from 'next';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { LocalityIndex } from '@/components/site/locality-index';
import { PageBanner } from '@/components/site/page-banner';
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
      <main id="contenu">
        <PageBanner title="Index des quartiers" width="max-w-6xl">
          {entries.length} quartiers de {city().name}, et le nombre de lieux que le guide y connaît.
        </PageBanner>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <LocalityIndex entries={entries} />
        </div>
      </main>
      <Footer />
    </>
  );
}
