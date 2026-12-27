import { ExternalLink, PencilLine, Phone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CopyButton } from '@/components/place/copy-button';
import { PlaceLayout } from '@/components/place/place-layout';
import { ReportDialog } from '@/components/place/report-dialog';
import { ShareMenu } from '@/components/place/share-menu';
import { OpenStatus } from '@/components/places/open-status';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { PlaceLink } from '@/components/site/pending-bar';
import { ServiceDown } from '@/components/site/service-down';
import { buttonStyles, LinkButton } from '@/components/ui/button-styles';
import { DemoTag } from '@/components/ui/demo-tag';
import { CategoryIcon } from '@/components/ui/icons';
import { categoryName, sectionOf } from '@/domain/categories';
import { DAY_NAMES, describeWeek, formatDay, localMoment, parseHours } from '@/domain/opening-hours';
import { placePath, type Place } from '@/domain/place';
import { city, env } from '@/lib/env';
import { formatDate, formatDistance } from '@/lib/format';
import { cn } from '@/lib/utils';
import { mapsConfig } from '@/server/maps';
import { findPlace, surroundings } from '@/server/place-page';
import { shareImageSize } from '@/server/share-image';
import { viewer } from '@/server/session';

type Props = { params: Promise<{ id: string; slug?: string[] }> };

const readId = async (params: Props['params']) => decodeURIComponent((await params).id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = await findPlace(await readId(params));
  if (!place) return { title: 'Lieu introuvable' };
  if (place === 'hidden') return { title: 'Lieu retiré du guide', robots: { index: false } };
  if (place === 'down') return { title: 'Service indisponible', robots: { index: false } };
  const where = [place.locality?.name, city().name].filter(Boolean).join(', ');
  const description = `${categoryName(place.category)} à ${where} : l’adresse par repère, le Plus Code, les lieux voisins et l’itinéraire à moto ou en voiture.`;
  return {
    title: `${place.name}, ${where}`,
    description,
    alternates: { canonical: placePath(place) },
    openGraph: {
      type: 'article',
      title: place.name,
      description,
      url: placePath(place),
      siteName: 'OAM-Places',
      locale: 'fr_FR',
      images: [{ url: `/lieu/${encodeURIComponent(place.id)}/apercu.png`, ...shareImageSize, alt: `${place.name}, ${where}` }],
    },
    robots: place.isDemo ? { index: false } : undefined,
  };
}

export default async function PlacePage({ params }: Props) {
  const place = await findPlace(await readId(params));
  if (!place) notFound();
  if (place === 'down') {
    return (
      <>
        <Header />
        <ServiceDown what="La fiche de ce lieu vient d’OpenAfricaMaps, qui est injoignable pour l’instant. Elle reviendra telle quelle." />
      </>
    );
  }
  if (place === 'hidden') return <Hidden />;

  const [around, person] = await Promise.all([surroundings(place), viewer()]);
  const { timeZone, name: cityName } = city();
  const section = place.category ? sectionOf(place.category) : undefined;
  const url = new URL(placePath(place), env().APP_URL).href;
  const where = [around.locality?.name, cityName].filter(Boolean).join(', ');
  const coordinates = `${place.position.latitude.toFixed(5)}, ${place.position.longitude.toFixed(5)}`;

  return (
    <>
      <Header />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredData(place, url, around) }}
      />
      <PlaceLayout
        key={place.id}
        place={{ id: place.id, name: place.name, position: place.position }}
        neighbours={around.nearby.map((p) => ({ id: p.id, position: p.position }))}
        maps={mapsConfig()}
        modes={around.modes}
        head={
          <>
            <nav aria-label="Fil d’Ariane" className="text-[0.9375rem] text-muted-foreground">
              <ol className="flex flex-wrap gap-x-2">
                {section && (
                  <li>
                    <Link href={`/carte?rubrique=${section.slug}`} className="link inline-block py-1">
                      {section.name}
                    </Link>
                  </li>
                )}
                {around.locality && (
                  <li className="flex gap-2">
                    {section && <span aria-hidden className="py-1">/</span>}
                    <Link
                      href={`/carte?${new URLSearchParams({ ...(section && { rubrique: section.slug }), quartier: around.locality.id })}`}
                      className="link inline-block py-1"
                    >
                      {around.locality.name}
                    </Link>
                  </li>
                )}
              </ol>
            </nav>
            <h1 className="title mt-4 text-[clamp(2.25rem,5vw,3.75rem)] [overflow-wrap:anywhere]">{place.name}</h1>
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-lg">
              <span className="inline-flex items-center gap-2">
                <CategoryIcon category={place.category} className="size-5 text-muted-foreground" />
                {categoryName(place.category)}
              </span>
              <OpenStatus place={place} timeZone={timeZone} showUnknown />
              {place.isDemo && <DemoTag />}
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {place.phone && (
                <a href={`tel:${place.phone.replace(/[^\d+]/g, '')}`} className={buttonStyles({ look: 'millet' })}>
                  <Phone aria-hidden />
                  Appeler
                </a>
              )}
              <ShareMenu title={place.name} text={around.landmark ? `${around.landmark}, ${where}` : where} url={url} />
              <LinkButton href={`/corriger/${encodeURIComponent(place.id)}`} look="outline">
                <PencilLine aria-hidden />
                Corriger
              </LinkButton>
            </div>
          </>
        }
      >
        <section aria-labelledby="titre-adresse" className="border-b py-9">
          <h2 id="titre-adresse" className="title text-2xl">
            Trouver l’endroit
          </h2>
          <p className="mt-4 max-w-[36ch] text-xl leading-snug font-semibold">{around.landmark ?? where}</p>
          <p className="mt-1.5 text-muted-foreground">
            {[around.street, around.locality?.name, around.area !== around.locality?.name && around.area, cityName]
              .filter((part, i, parts) => part && parts.indexOf(part) === i)
              .join(', ')}
          </p>
          <dl className="mt-5 grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-1">
            {around.plusCode && (
              <>
                <dt className="text-muted-foreground">Plus Code</dt>
                <dd>
                  <CopyButton label="Copier le Plus Code" text={around.plusCode.global}>
                    <strong className="font-semibold">{around.plusCode.local}</strong>
                  </CopyButton>
                </dd>
              </>
            )}
            {place.phone && (
              <>
                <dt className="text-muted-foreground">Téléphone</dt>
                <dd>
                  <CopyButton label="Copier le numéro" text={place.phone}>
                    {place.phone}
                  </CopyButton>
                </dd>
              </>
            )}
            <dt className="text-muted-foreground">Coordonnées</dt>
            <dd>
              <CopyButton label="Copier les coordonnées" text={coordinates}>
                {coordinates}
              </CopyButton>
            </dd>
            {around.stop && (
              <>
                <dt className="text-muted-foreground">Transport</dt>
                <dd className="py-1.5">
                  Arrêt {around.stop.name}, à {formatDistance(around.stop.distanceMeters ?? 0)}
                </dd>
              </>
            )}
            {place.website && (
              <>
                <dt className="text-muted-foreground">Site web</dt>
                <dd className="min-w-0 py-1.5">
                  <a href={place.website} rel="noopener nofollow ugc" target="_blank" className="link block truncate">
                    {place.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                  </a>
                </dd>
              </>
            )}
          </dl>
        </section>

        <Hours place={place} timeZone={timeZone} />

        {around.nearby.length > 0 && (
          <section aria-labelledby="titre-voisins" className="border-b py-9">
            <h2 id="titre-voisins" className="title text-2xl">
              À côté
            </h2>
            <ul className="mt-4">
              {around.nearby.map((near) => (
                <li key={near.id}>
                  <PlaceLink
                    href={placePath(near)}
                    className="group -mx-3 flex min-h-12 items-baseline gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-accent"
                  >
                    <span className="min-w-0">
                      <span className="font-semibold">{near.name}</span>{' '}
                      <span className="text-[0.9375rem] text-muted-foreground">{categoryName(near.category)}</span>
                    </span>
                    <span aria-hidden className="leader" />
                    <span className="figures shrink-0 text-[0.9375rem]">
                      {formatDistance(near.distanceMeters ?? 0)}
                    </span>
                  </PlaceLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label="Source" className="pt-9 text-[0.9375rem] text-muted-foreground">
          <p className="max-w-[56ch]">
            {place.source === 'local' && !place.corrected
              ? `Lieu ajouté par une personne du quartier, relu le ${formatDate(place.updatedAt, timeZone)}.`
              : place.corrected
                ? `Fiche d’OpenStreetMap corrigée par une personne du quartier, relue le ${formatDate(place.updatedAt, timeZone)}.`
                : `Fiche d’OpenStreetMap, mise à jour le ${formatDate(place.updatedAt, timeZone)}.`}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1">
            {place.osmUrl && (
              <a href={place.osmUrl} rel="noopener" target="_blank" className="link inline-flex items-center gap-1.5 py-2">
                Voir sur OpenStreetMap
                <ExternalLink aria-hidden className="size-4" />
              </a>
            )}
            <ReportDialog placeId={place.id} placeName={place.name} signedIn={!!person} returnTo={placePath(place)} />
          </div>
        </section>
      </PlaceLayout>
      <Footer />
    </>
  );
}

function Hours({ place, timeZone }: { place: Place; timeZone: string }) {
  const week = parseHours(place.openingHours);
  const today = localMoment(new Date(), timeZone).day;
  const lines = week ? describeWeek(week) : [];
  return (
    <section aria-labelledby="titre-horaires" className="border-b py-9">
      <h2 id="titre-horaires" className="title text-2xl">
        Horaires
      </h2>
      {lines.length === 1 ? (
        <p className="figures mt-3 text-lg">{lines[0]}</p>
      ) : week ? (
        <table className="mt-4 w-full max-w-md">
          <caption className="sr-only">Horaires de {place.name}</caption>
          <tbody>
            {week.map((intervals, day) => (
              <tr key={DAY_NAMES[day]} className={cn(day === today && 'bg-millet-wash font-semibold')}>
                <th scope="row" className="rounded-l-md py-1.5 pl-3 text-left font-[inherit] first-letter:uppercase">
                  {DAY_NAMES[day]}
                  {day === today && <span className="sr-only"> (aujourd’hui)</span>}
                </th>
                <td className="figures rounded-r-md py-1.5 pr-3 text-right">{formatDay(intervals)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : place.openingHours ? (
        <p className="mt-3">{place.openingHours}</p>
      ) : (
        <p className="mt-3 max-w-[48ch] text-muted-foreground">
          Personne ne les a encore donnés.{' '}
          <Link href={`/corriger/${encodeURIComponent(place.id)}`} className="link text-foreground">
            Les écrire
          </Link>
        </p>
      )}
    </section>
  );
}

function Hidden() {
  return (
    <>
      <Header />
      <main id="contenu" className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
        <h1 className="title text-4xl">Ce lieu n’est plus dans le guide</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-muted-foreground">
          Il a été retiré après un signalement : il a fermé, ou figurait deux fois.
        </p>
        <LinkButton href="/carte" className="mt-8">
          Ouvrir la carte
        </LinkButton>
      </main>
    </>
  );
}

const SCHEMA_TYPES: Record<string, string> = {
  restaurants: 'Restaurant',
  pharmacies: 'Pharmacy',
  sante: 'MedicalClinic',
  'stations-service': 'GasStation',
  hotels: 'Hotel',
  banques: 'BankOrCreditUnion',
  commerces: 'Store',
};

function structuredData(place: Place, url: string, around: Awaited<ReturnType<typeof surroundings>>): string {
  const section = place.category ? sectionOf(place.category)?.slug : undefined;
  const { name, country } = city();
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': (section && SCHEMA_TYPES[section]) ?? 'Place',
    name: place.name,
    url,
    geo: { '@type': 'GeoCoordinates', ...place.position },
    address: {
      '@type': 'PostalAddress',
      streetAddress: [around.landmark, around.street].filter(Boolean).join(', ') || undefined,
      addressLocality: around.locality?.name ?? name,
      addressRegion: name,
      addressCountry: country,
    },
    telephone: place.phone ?? undefined,
    openingHours: place.openingHours ?? undefined,
    sameAs: [place.osmUrl, place.website].filter(Boolean),
    // Un nom contenant « </script> » ne doit pas fermer la balise.
  }).replaceAll('<', '\\u003c');
}
