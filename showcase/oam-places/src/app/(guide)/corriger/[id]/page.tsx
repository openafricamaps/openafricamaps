import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PlaceForm } from '@/components/forms/place-form';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { ServiceDown } from '@/components/site/service-down';
import { placePath } from '@/domain/place';
import { mapsConfig } from '@/server/maps';
import { fieldsOf } from '@/server/contributions';
import { findPlace } from '@/server/place-page';
import { requireViewer } from '@/server/session';

export const metadata: Metadata = { title: 'Corriger une fiche', robots: { index: false } };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  await requireViewer(`/corriger/${encodeURIComponent(id)}`);
  const place = await findPlace(id);
  if (!place || place === 'hidden') notFound();
  if (place === 'down') {
    return (
      <>
        <Header />
        <ServiceDown what="La fiche à corriger est injoignable pour l’instant." />
      </>
    );
  }
  return (
    <>
      <Header />
      <main id="contenu" className="mx-auto max-w-3xl px-4 pt-10 pb-20 sm:px-6">
        <p className="text-muted-foreground">
          <Link href={placePath(place)} className="link">
            {place.name}
          </Link>
        </p>
        <h1 className="title mt-2 text-[clamp(2.25rem,5vw,3.5rem)]">Corriger la fiche</h1>
        <p className="mt-3 mb-10 max-w-[56ch] text-lg text-muted-foreground">
          Changez seulement ce qui est faux ou ce qui manque.
        </p>
        <PlaceForm
          key={place.id}
          maps={mapsConfig()}
          center={place.position}
          editing={{ id: place.id, fields: fieldsOf(place) }}
        />
      </main>
      <Footer />
    </>
  );
}
