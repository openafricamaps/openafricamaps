import type { Metadata } from 'next';
import { PlaceForm } from '@/components/forms/place-form';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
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
      <main id="contenu" className="mx-auto max-w-3xl px-4 pt-10 pb-20 sm:px-6">
        <h1 className="title text-[clamp(2.25rem,5vw,3.5rem)]">Ajouter un lieu</h1>
        <p className="mt-3 mb-10 max-w-[56ch] text-lg text-muted-foreground">
          Un commerce, un service, un lieu utile de {name} qui manque au guide.
        </p>
        <PlaceForm maps={mapsConfig()} center={center} />
      </main>
      <Footer />
    </>
  );
}
