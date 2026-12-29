import { MapPin, Plus, Sparkles, UserCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { after } from 'next/server';
import { Suspense } from 'react';
import { AreaCard } from '@/components/home/area-card';
import { CityHero } from '@/components/home/city-hero';
import { OpenNow, OpenNowWaiting } from '@/components/home/open-now';
import { Footer } from '@/components/site/footer';
import { PlaceLink } from '@/components/site/pending-bar';
import { Header } from '@/components/site/header';
import { Weave } from '@/components/site/weave';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CategoryTile } from '@/components/ui/category-tile';
import { DemoTag } from '@/components/ui/demo-tag';
import { CategoryIcon } from '@/components/ui/icons';
import { LinkButton } from '@/components/ui/button-styles';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { MORE_SECTIONS, SECTIONS, categoryName } from '@/domain/categories';
import { placePath } from '@/domain/place';
import { toneOf } from '@/domain/tones';
import { city } from '@/lib/env';
import { formatDate, formatNumber } from '@/lib/format';
import { cityMap } from '@/server/city-map';
import { largestLocalities, localities, refreshGuideIndexIfOld, sectionCounts } from '@/server/guide-index';
import { recentPlaces } from '@/server/recent';

export const metadata: Metadata = { alternates: { canonical: '/' } };

const STEPS = [
  { icon: MapPin, text: 'Vous posez le lieu sur la carte' },
  { icon: UserCheck, text: 'Une personne relit votre proposition' },
  { icon: Sparkles, text: 'Il entre dans le guide, pour tout le monde' },
];

export default async function HomePage() {
  const { name, timeZone } = city();
  const [{ sections, total, updatedAt }, areas, largest, map, recent] = await Promise.all([
    sectionCounts(),
    localities(),
    largestLocalities(9),
    cityMap(),
    recentPlaces(4),
  ]);
  after(refreshGuideIndexIfOld);

  return (
    <>
      <Header search={false} />
      <main id="contenu">
        <CityHero name={name} total={total} areas={areas.length} {...map} />

        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <section aria-labelledby="sommaire" className="pt-12 sm:pt-16">
            <h2 id="sommaire" className="title text-xl">
              Que cherchez-vous ?
            </h2>
            <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {sections.map((section, i) => {
                const category = SECTIONS[i]?.categories[0];
                return (
                  <li key={section.slug}>
                    <Link
                      href={`/carte?rubrique=${section.slug}`}
                      data-tone={toneOf(category)}
                      className="group relative flex h-full min-h-32 flex-col justify-between gap-4 overflow-hidden rounded-xl border border-tone-line bg-tone-wash p-4 transition-shadow hover:shadow-md"
                    >
                      <CategoryIcon
                        category={category}
                        className="absolute -right-4 -bottom-5 size-24 text-tone opacity-12 transition-transform duration-300 group-hover:-translate-x-1 group-hover:-translate-y-1 motion-reduce:transform-none"
                      />
                      <CategoryTile category={category} solid />
                      <span className="relative">
                        <span className="block leading-snug font-medium">{section.name}</span>
                        <span className="figures block text-sm text-muted-foreground">
                          {section.count > 0 ? `${formatNumber(section.count)} lieux` : 'Pas encore compté'}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <ul aria-label="Autres rubriques" className="mt-4 flex flex-wrap gap-2">
              {MORE_SECTIONS.map((section) => (
                <li key={section.slug}>
                  <Badge asChild variant="outline" className="h-10 gap-2 bg-card px-3.5 text-sm hover:shadow-sm">
                    <Link href={`/carte?rubrique=${section.slug}`} data-tone={toneOf(section.categories[0])}>
                      <CategoryIcon category={section.categories[0]} className="size-4! text-tone" />
                      {section.name}
                    </Link>
                  </Badge>
                </li>
              ))}
            </ul>
          </section>

          <Suspense fallback={<OpenNowWaiting />}>
            <OpenNow />
          </Suspense>

          {largest.length > 0 && (
            <section aria-labelledby="quartiers" className="pt-14 sm:pt-18">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <h2 id="quartiers" className="title text-xl">
                  Les quartiers les plus fournis
                </h2>
                <Link href="/quartiers" className="link py-2 text-sm">
                  Les {areas.length} quartiers, de A à Z
                </Link>
              </div>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {largest.map((area) => (
                  <li key={area.id} className="max-sm:nth-[n+6]:hidden">
                    <AreaCard area={area} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            aria-labelledby="habitants"
            className="relative mt-14 overflow-hidden rounded-2xl bg-brand text-white sm:mt-20"
          >
            <Weave className="opacity-10" />
            <div className="relative grid gap-8 p-6 sm:p-10 md:grid-cols-[6fr_7fr] md:gap-12">
              <div>
                <h2 id="habitants" className="title text-2xl">
                  Il manque un lieu ?
                </h2>
                <p className="mt-3 max-w-[42ch]">
                  Vous connaissez votre quartier mieux que personne. Le guide se complète avec vous.
                </p>
                <ol className="mt-6 space-y-3">
                  {STEPS.map(({ icon: Icon, text }) => (
                    <li key={text} className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/15">
                        <Icon aria-hidden className="size-4.5" />
                      </span>
                      {text}
                    </li>
                  ))}
                </ol>
                <LinkButton href="/ajouter" look="outline" className="mt-7 bg-white text-[#1c2740] ring-0 hover:bg-white/90">
                  <Plus aria-hidden />
                  Ajouter un lieu
                </LinkButton>
              </div>
              {recent.length > 0 && (
                <Card className="gap-2 border-0 py-5 text-card-foreground">
                  <CardHeader className="px-5">
                    <CardTitle>
                      <h3>Entrés récemment dans le guide</h3>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-2">
                    <ul>
                      {recent.map((place) => (
                        <li key={place.id}>
                          <Item asChild size="sm" className="flex-nowrap gap-3 px-3 py-2.5">
                            <PlaceLink href={placePath(place)}>
                              <ItemMedia>
                                <CategoryTile category={place.category} />
                              </ItemMedia>
                              <ItemContent className="min-w-0 gap-0">
                                <ItemTitle>
                                  {place.name}
                                  {place.isDemo && <DemoTag />}
                                </ItemTitle>
                                <ItemDescription>
                                  {[categoryName(place.category), place.localityName].filter(Boolean).join(', ')}
                                </ItemDescription>
                              </ItemContent>
                              <span className="shrink-0 text-right text-sm text-muted-foreground max-sm:hidden">
                                {place.corrected ? 'Corrigé' : 'Ajouté'}
                                <br />
                                {formatDate(place.updatedAt, timeZone).replace(/ \d{4}$/, '')}
                              </span>
                            </PlaceLink>
                          </Item>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </div>
          </section>
        </div>
      </main>
      <Footer indexedAt={updatedAt} />
    </>
  );
}
