import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PlaceForm } from '@/components/forms/place-form';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { PageBanner } from '@/components/site/page-banner';
import { ServiceDown } from '@/components/site/service-down';
import { CategoryTile } from '@/components/ui/category-tile';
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
      <main id="contenu">
        <PageBanner
          title="Corriger la fiche"
          above={
            <Link href={placePath(place)} className="mb-3 flex w-fit items-center gap-2.5">
              <CategoryTile category={place.category} size="sm" solid />
              <span className="link">{place.name}</span>
            </Link>
          }
        >
          Changez seulement ce qui est faux ou ce qui manque.
        </PageBanner>
        <div className="mx-auto max-w-3xl px-4 pt-6 sm:px-6">
          <PlaceForm
            key={place.id}
            maps={mapsConfig()}
            center={place.position}
            editing={{ id: place.id, fields: fieldsOf(place) }}
          />
        </div>
      </main>
      <Footer />
    </>
  );
}
