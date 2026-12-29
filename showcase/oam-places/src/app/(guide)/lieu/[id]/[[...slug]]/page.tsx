import { Clock, Compass, ExternalLink, MapPin, PencilLine, Phone } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CopyButton } from '@/components/place/copy-button';
import { Panel } from '@/components/place/panel';
import { PlaceLayout } from '@/components/place/place-layout';
import { ReportDialog } from '@/components/place/report-dialog';
import { ShareMenu } from '@/components/place/share-menu';
import { WeekHours } from '@/components/place/week-hours';
import { OpenStatus } from '@/components/places/open-status';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { PlaceLink } from '@/components/site/pending-bar';
import { ServiceDown } from '@/components/site/service-down';
import { Weave } from '@/components/site/weave';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { buttonStyles, LinkButton } from '@/components/ui/button-styles';
import { CategoryTile } from '@/components/ui/category-tile';
import { DemoTag } from '@/components/ui/demo-tag';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { categoryName, sectionOf } from '@/domain/categories';
import { describeWeek, localMoment, parseHours } from '@/domain/opening-hours';
import { placePath, type Place } from '@/domain/place';
import { toneOf } from '@/domain/tones';
import { city, env } from '@/lib/env';
import { formatDate, formatDistance } from '@/lib/format';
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
        place={{ id: place.id, name: place.name, position: place.position, category: place.category }}
        neighbours={around.nearby.map((p) => ({ id: p.id, position: p.position, category: p.category }))}
        maps={mapsConfig()}
        modes={around.modes}
        head={
          <div data-tone={toneOf(place.category)} className="relative overflow-hidden rounded-2xl border border-tone-line bg-tone-wash p-5 sm:p-6">
            <Weave className="text-tone opacity-8 [mask-image:linear-gradient(to_left,black,transparent_75%)]" />
            <Breadcrumb aria-label="Fil d’Ariane" className="relative">
              <BreadcrumbList>
                {section && (
                  <BreadcrumbItem>
                    <BreadcrumbLink asChild className="py-1">
                      <Link href={`/carte?rubrique=${section.slug}`}>{section.name}</Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                )}
                {section && around.locality && <BreadcrumbSeparator />}
                {around.locality && (
                  <BreadcrumbItem>
                    <BreadcrumbLink asChild className="py-1">
                      <Link
                        href={`/carte?${new URLSearchParams({ ...(section && { rubrique: section.slug }), quartier: around.locality.id })}`}
                      >
                        {around.locality.name}
                      </Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                )}
              </BreadcrumbList>
            </Breadcrumb>
            <div className="relative mt-4 flex items-start gap-4">
              <CategoryTile category={place.category} size="lg" solid />
              <div className="min-w-0">
                <h1 className="title text-2xl sm:text-3xl [overflow-wrap:anywhere]">{place.name}</h1>
                <p className="mt-1">{categoryName(place.category)}</p>
              </div>
            </div>
            <div className="relative mt-4 flex flex-wrap items-center gap-2">
              <OpenStatus place={place} timeZone={timeZone} showUnknown pill />
              {place.isDemo && <DemoTag />}
            </div>
            <div className="relative mt-5 flex flex-wrap gap-2.5">
              {place.phone && (
                <a href={`tel:${place.phone.replace(/[^\d+]/g, '')}`} className={buttonStyles()}>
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
          </div>
        }
      >
        <Panel id="adresse" title="Trouver l’endroit" icon={<MapPin />} tone="terre">
          <p className="max-w-[40ch] font-medium">{around.landmark ?? where}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {[around.street, around.locality?.name, around.area !== around.locality?.name && around.area, cityName]
              .filter((part, i, parts) => part && parts.indexOf(part) === i)
              .join(', ')}
          </p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-1 text-sm">
            {around.plusCode && (
              <>
                <dt className="text-muted-foreground">Plus Code</dt>
                <dd>
                  <CopyButton label="Copier le Plus Code" text={around.plusCode.global}>
                    <strong className="font-medium">{around.plusCode.local}</strong>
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
        </Panel>

        <Hours place={place} timeZone={timeZone} />

        {around.nearby.length > 0 && (
          <Panel id="voisins" title="À côté" icon={<Compass />} tone="nuit">
            <ul className="-mx-2 grid gap-1 sm:grid-cols-2">
              {around.nearby.map((near) => (
                <li key={near.id}>
                  <Item asChild size="sm" className="h-full flex-nowrap items-start gap-3 p-2">
                    <PlaceLink href={placePath(near)}>
                      <ItemMedia>
                        <CategoryTile category={near.category} />
                      </ItemMedia>
                      <ItemContent className="min-w-0 gap-0">
                        <ItemTitle>{near.name}</ItemTitle>
                        <ItemDescription>
                          {categoryName(near.category)}, à {formatDistance(near.distanceMeters ?? 0)}
                        </ItemDescription>
                      </ItemContent>
                    </PlaceLink>
                  </Item>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        <section aria-label="Source" className="px-1 pt-3 text-sm text-muted-foreground">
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
  const lines = week ? describeWeek(week) : [];
  return (
    <Panel id="horaires" title="Horaires" icon={<Clock />} tone="feuille">
      {lines.length === 1 ? (
        <p className="figures">{lines[0]}</p>
      ) : week ? (
        <div className="-mx-2">
          <WeekHours week={week} name={place.name} now={localMoment(new Date(), timeZone)} />
        </div>
      ) : place.openingHours ? (
        <p>{place.openingHours}</p>
      ) : (
        <p className="max-w-[48ch] text-muted-foreground">
          Personne ne les a encore donnés.{' '}
          <Link href={`/corriger/${encodeURIComponent(place.id)}`} className="link text-foreground">
            Les écrire
          </Link>
        </p>
      )}
    </Panel>
  );
}

function Hidden() {
  return (
    <>
      <Header />
      <main id="contenu" className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
        <h1 className="title text-2xl sm:text-3xl">Ce lieu n’est plus dans le guide</h1>
        <p className="mt-4 max-w-[52ch] text-muted-foreground">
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
