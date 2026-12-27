'use client';

import { OpenStatus } from '@/components/places/open-status';
import { InlineDemoTag } from '@/components/ui/demo-tag';
import { PlaceLink } from '@/components/site/pending-bar';
import { buttonStyles } from '@/components/ui/button-styles';
import { categoryName } from '@/domain/categories';
import { placePath, type Place } from '@/domain/place';
import { formatDistance } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Une ligne de la liste. Son numéro est celui du repère sur la carte. */
export function PlaceRow({
  place,
  number,
  timeZone,
  chosen,
  hovered,
  onChoose,
  onHover,
}: {
  place: Place;
  number: number;
  timeZone: string;
  chosen: boolean;
  hovered: boolean;
  onChoose: () => void;
  onHover: (on: boolean) => void;
}) {
  return (
    <li
      id={`lieu-${place.id}`}
      onPointerEnter={(event) => event.pointerType === 'mouse' && onHover(true)}
      onPointerLeave={() => onHover(false)}
      className={cn(
        'scroll-my-24 border-b transition-colors',
        chosen ? 'bg-millet-wash' : hovered && 'bg-accent/70',
      )}
    >
      <button
        type="button"
        aria-expanded={chosen}
        onClick={onChoose}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
        className="flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left focus-visible:-outline-offset-3 md:px-6"
      >
        <span
          className={cn(
            'title figures mt-px grid h-7 min-w-7 shrink-0 place-items-center rounded-sm px-1 text-base transition-colors',
            chosen ? 'bg-millet text-millet-ink' : 'bg-secondary text-secondary-foreground',
          )}
        >
          {number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-semibold">
            {place.name}
            {place.isDemo && <InlineDemoTag />}
          </span>
          <span className="block text-[0.9375rem] text-muted-foreground">
            {[categoryName(place.category), place.locality?.name].filter(Boolean).join(', ')}
          </span>
          <OpenStatus place={place} timeZone={timeZone} className="block text-[0.9375rem]" />
        </span>
        {place.distanceMeters !== null && (
          <span className="figures shrink-0 pt-px text-[0.9375rem] text-muted-foreground">
            {formatDistance(place.distanceMeters)}
          </span>
        )}
      </button>
      <div
        className={cn(
          'grid transition-[grid-template-rows] duration-[calc(320ms*var(--kf-speed,1))] ease-house motion-reduce:transition-none',
          chosen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden" inert={!chosen}>
          <div className="flex gap-2 px-4 pb-4 pl-14 md:px-6 md:pl-16">
            <PlaceLink href={placePath(place)} className={buttonStyles({ size: 'sm' })}>
              Ouvrir la fiche
            </PlaceLink>
            <PlaceLink href={`${placePath(place)}#itineraire`} className={buttonStyles({ look: 'outline', size: 'sm' })}>
              Y aller
            </PlaceLink>
          </div>
        </div>
      </div>
    </li>
  );
}
