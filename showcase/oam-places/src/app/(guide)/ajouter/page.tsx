import type { Metadata } from 'next';
import { PlaceForm } from '@/components/forms/place-form';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { PageBanner } from '@/components/site/page-banner';
import { city } from '@/lib/env';
import { mapsConfig } from '@/server/maps';
import { requireViewer } from '@/server/session';

export const metadata: Metadata = { title: 'Ajouter un lieu', robots: { index: false } };

export default async function AddPage() {
  await requireViewer('/ajouter');
  const { name, center } = city();
  return (
    <>
      <Header />
      <main id="contenu">
        <PageBanner title="Ajouter un lieu">
          Un commerce, un service, un lieu utile de {name} qui manque au guide.
        </PageBanner>
        <div className="mx-auto max-w-3xl px-4 pt-6 sm:px-6">
          <PlaceForm maps={mapsConfig()} center={center} />
        </div>
      </main>
      <Footer />
    </>
  );
}
