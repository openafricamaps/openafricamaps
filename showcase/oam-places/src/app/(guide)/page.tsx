import { ArrowRight, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { after } from 'next/server';
import { NearMeButton } from '@/components/places/near-me-button';
import { Footer } from '@/components/site/footer';
import { PlaceLink } from '@/components/site/pending-bar';
import { Header } from '@/components/site/header';
import { DyeBand } from '@/components/site/mark';
import { SearchBox } from '@/components/site/search-box';
import { InlineDemoTag } from '@/components/ui/demo-tag';
import { CategoryIcon } from '@/components/ui/icons';
import { LinkButton, buttonStyles } from '@/components/ui/button-styles';
import { MORE_SECTIONS, SECTIONS, categoryName } from '@/domain/categories';
import { placePath } from '@/domain/place';
import { at } from '@/lib/api';
import { city } from '@/lib/env';
import { formatDate, formatNumber } from '@/lib/format';
import { localities, refreshGuideIndexIfOld, sectionCounts, type LocalityEntry } from '@/server/guide-index';
import { recentPlaces } from '@/server/recent';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function HomePage() {
  const { name, timeZone } = city();
  const [{ sections, total, updatedAt }, areas, recent] = await Promise.all([
    sectionCounts(),
    localities(),
    recentPlaces(5),
  ]);
  after(refreshGuideIndexIfOld);
  const largest = [...areas].sort((a, b) => b.count - a.count).slice(0, 18);

  return (
    <>
      <div className="bg-cover">
        <Header tone="cover" />
      </div>
      <main id="contenu">
      <div className="bg-cover">
        <div className="mx-auto max-w-6xl px-4 pt-10 pb-12 sm:px-6 sm:pt-20 sm:pb-20">
          <h1 className="title rise text-[clamp(3.1rem,9vw,6.4rem)] text-millet">
            {name},
            <br />
            quartier par quartier
          </h1>
          <div className="mt-9 max-w-2xl sm:mt-12">
            <SearchBox size="lg" className="rise" />
            <div className="rise mt-3 flex flex-wrap gap-x-1 gap-y-1 text-cover-ink">
              <NearMeButton className="text-cover-ink hover:bg-cover-line/60 hover:text-white" />
              <Link
                href="/carte"
                className={buttonStyles(
                  { look: 'quiet' },
                  'px-3.5 text-cover-ink hover:bg-cover-line/60 hover:text-white',
                )}
              >
                Ouvrir la carte
                <ArrowRight aria-hidden />
              </Link>
            </div>
          </div>
        </div>
        <DyeBand />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <section aria-labelledby="sommaire" className="pt-14 sm:pt-20">
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
            <h2 id="sommaire" className="title text-[2.25rem] sm:text-5xl">
              Sommaire
            </h2>
            {total > 0 && (
              <p className="figures text-muted-foreground">{formatNumber(total)} lieux dans le guide</p>
            )}
          </div>
          <ol className="mt-6 grid gap-x-16 sm:mt-8 md:grid-cols-2 md:grid-rows-4 md:grid-flow-col">
            {sections.map((section, i) => (
              <li key={section.slug} className="border-b">
                <Link
                  href={`/carte?rubrique=${section.slug}`}
                  className="group flex min-h-16 items-end gap-3 py-3.5 text-lg transition-[padding] hover:pl-2 focus-visible:pl-2 motion-reduce:transition-none sm:text-xl"
                >
                  <CategoryIcon
                    category={SECTIONS[i]?.categories[0]}
                    className="mb-[0.2em] size-5 shrink-0 text-muted-foreground group-hover:text-foreground"
                  />
                  <span className="font-semibold">{section.name}</span>
                  <span aria-hidden className="leader mb-[0.3em]" />
                  <span className="figures title text-2xl sm:text-[1.75rem]">
                    {section.count > 0 ? formatNumber(section.count) : '–'}
                    <span className="sr-only"> lieux</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="mt-6 leading-8 text-muted-foreground">
            Et aussi :{' '}
            {MORE_SECTIONS.map((section, i) => (
              <span key={section.slug}>
                <Link href={`/carte?rubrique=${section.slug}`} className="link text-foreground">
                  {section.name.toLowerCase()}
                </Link>
                {i < MORE_SECTIONS.length - 1 ? ', ' : '.'}
              </span>
            ))}
          </p>
        </section>

        {largest.length > 0 && (
          <section aria-labelledby="quartiers" className="pt-20 sm:pt-28">
            <h2 id="quartiers" className="title text-[2.25rem] sm:text-5xl">
              Choisir un quartier
            </h2>
            <ul className="mt-6 flex flex-wrap items-baseline gap-x-5 gap-y-1 sm:mt-8 sm:gap-x-8 sm:gap-y-2">
              {largest.map((area) => (
                <li key={area.id}>
                  <Link
                    href={`/carte?quartier=${area.id}&centre=${at(area.center)}&zoom=14.5`}
                    className={`title inline-block rounded-sm py-1.5 decoration-millet decoration-4 underline-offset-[0.18em] hover:underline ${sizeOf(area, largest)}`}
                  >
                    {area.name}
                    <span className="figures ml-1.5 align-super font-sans text-sm font-normal tracking-normal text-muted-foreground">
                      {area.count}
                      <span className="sr-only"> lieux</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <LinkButton href="/quartiers" look="outline" className="mt-8">
              Les {areas.length} quartiers, de A à Z
            </LinkButton>
          </section>
        )}

        <section aria-labelledby="habitants" className="grid gap-x-16 gap-y-8 pt-20 sm:pt-28 md:grid-cols-[5fr_7fr]">
          <div>
            <h2 id="habitants" className="title text-[2.25rem] sm:text-5xl">
              Il manque un lieu ?
            </h2>
            <p className="mt-4 max-w-[42ch] text-lg text-muted-foreground">
              Posez-le sur la carte. Une personne relit chaque proposition avant qu’elle entre dans le guide.
            </p>
            <LinkButton href="/ajouter" className="mt-6">
              <Plus aria-hidden />
              Ajouter un lieu
            </LinkButton>
          </div>
          {recent.length > 0 && (
            <div>
              <h3 className="text-[0.9375rem] font-semibold text-muted-foreground">Entrés récemment dans le guide</h3>
              <ul className="mt-2">
                {recent.map((place) => (
                  <li key={place.id} className="border-b last:border-0">
                    <PlaceLink href={placePath(place)} className="group flex items-start gap-3.5 py-4">
                      <CategoryIcon category={place.category} className="mt-1 size-5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="text-lg font-semibold group-hover:underline">{place.name}</span>
                        {place.isDemo && <InlineDemoTag />}
                        <span className="block text-muted-foreground">
                          {[categoryName(place.category), place.localityName].filter(Boolean).join(', ')}
                          {place.corrected && ' · fiche corrigée'}
                        </span>
                      </span>
                      <span className="shrink-0 pt-1 text-sm text-muted-foreground max-sm:hidden">
                        {formatDate(place.updatedAt, timeZone)}
                      </span>
                    </PlaceLink>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
      </main>
      <Footer indexedAt={updatedAt} />
    </>
  );
}

/** Trois corps de texte, selon le nombre de lieux du quartier. */
function sizeOf(area: LocalityEntry, all: LocalityEntry[]): string {
  const most = all[0]?.count ?? 1;
  const share = area.count / most;
  if (share > 0.55) return 'text-3xl sm:text-5xl';
  if (share > 0.38) return 'text-2xl sm:text-4xl';
  return 'text-xl sm:text-2xl';
}
