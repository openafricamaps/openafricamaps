import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { NearMeButton } from '@/components/places/near-me-button';
import { SearchBox } from '@/components/site/search-box';
import { buttonStyles } from '@/components/ui/button-styles';
import { at } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CityPin } from '@/server/city-map';

/** Le haut de l'accueil : la recherche, posée sur la carte de la ville et ses quartiers. */
export function CityHero({
  name,
  total,
  areas,
  frame,
  pins,
}: {
  name: string;
  total: number;
  areas: number;
  frame: string;
  pins: readonly CityPin[];
}) {
  const image = (theme: string) => `url("/api/city-map?theme=${theme}&cadre=${encodeURIComponent(frame)}")`;
  return (
    <div className="relative border-b bg-wash">
      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-10 pb-7 sm:px-6 sm:pt-14 lg:pointer-events-none lg:flex lg:min-h-[31rem] lg:flex-col lg:justify-center lg:py-14">
        <div className="lg:pointer-events-auto lg:w-[29rem]">
          <h1 className="title rise text-3xl sm:text-4xl">{name}, quartier par quartier</h1>
          <p className="rise mt-3 max-w-[40ch] text-muted-foreground sm:text-lg">
            {total > 0 && `${formatNumber(total)} lieux dans ${formatNumber(areas)} quartiers. `}
            Le repère le plus proche, les horaires, l’itinéraire à moto.
          </p>
          <SearchBox size="lg" className="rise mt-7 shadow-lg shadow-brand/10" />
          <div className="rise mt-4 flex flex-wrap gap-2.5">
            <Link href="/carte" className={buttonStyles()}>
              Ouvrir la carte
              <ArrowRight aria-hidden />
            </Link>
            <NearMeButton />
          </div>
        </div>
      </div>

      <div
        style={{ '--clair': image('light'), '--sombre': image('dark') } as CSSProperties}
        className="relative h-72 overflow-hidden sm:h-96 lg:absolute lg:inset-0 lg:h-auto"
      >
        {/* Le plan garde ses proportions : une position en pourcentage tombe juste. */}
        <div className="absolute top-0 right-0 aspect-[2/1] h-full 2xl:right-[calc(50%-46rem)]">
          <div
            aria-hidden
            className="absolute inset-0 bg-(image:--clair) bg-cover [mask-image:linear-gradient(to_right,transparent,black_12%)] lg:[mask-image:linear-gradient(to_right,transparent_12%,black_52%)] 2xl:[mask-image:linear-gradient(to_right,transparent_12%,black_52%,black_84%,transparent)] dark:bg-(image:--sombre)"
          />
          <nav aria-label={`Quartiers de ${name} sur la carte`}>
            <ul>
              {pins.map(({ area, left, top, always }) => (
                <li
                  key={area.id}
                  style={{ left: `${left}%`, top: `${top}%` }}
                  className={cn('absolute -translate-1/2 hover:z-10 focus-within:z-10', !always && 'max-lg:hidden')}
                >
                  <Link
                    href={`/carte?quartier=${area.id}&centre=${at(area.center)}&zoom=14.5`}
                    className="flex h-8 items-center gap-1.5 rounded-full bg-card pr-3 pl-1 text-xs font-medium whitespace-nowrap shadow-md ring-1 ring-border transition-[background-color,box-shadow,scale] hover:scale-105 hover:shadow-lg motion-reduce:hover:scale-100"
                  >
                    <span className="figures grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-white">
                      {formatNumber(area.count)}
                      <span className="sr-only"> lieux à </span>
                    </span>
                    {area.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <p className="absolute right-3 bottom-2 rounded-sm bg-card/85 px-1.5 py-0.5 text-xs text-muted-foreground">
          <a href="https://www.openstreetmap.org/copyright" className="hover:underline">
            © OpenStreetMap
          </a>
          , OpenAfricaMaps
        </p>
      </div>
    </div>
  );
}
