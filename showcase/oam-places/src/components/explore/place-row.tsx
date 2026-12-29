'use client';

import { OpenStatus } from '@/components/places/open-status';
import { CategoryTile } from '@/components/ui/category-tile';
import { DemoTag } from '@/components/ui/demo-tag';
import { PlaceLink } from '@/components/site/pending-bar';
import { buttonStyles } from '@/components/ui/button-styles';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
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
        chosen ? 'bg-millet-wash' : hovered && 'bg-accent/60',
      )}
    >
      <Item asChild size="sm" className="w-full cursor-pointer flex-nowrap items-start gap-3 rounded-none border-0 text-left focus-visible:ring-inset md:px-6">
        <button
          type="button"
          aria-expanded={chosen}
          onClick={onChoose}
          onFocus={() => onHover(true)}
          onBlur={() => onHover(false)}
        >
          <ItemMedia className="relative">
            <CategoryTile category={place.category} solid={chosen} className="transition-colors" />
            <span
              className={cn(
                'figures absolute -bottom-1.5 -left-1.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-medium ring-2 ring-card',
                chosen ? 'bg-millet text-millet-ink' : 'bg-foreground text-background',
              )}
            >
              {number}
            </span>
          </ItemMedia>
          <ItemContent className="min-w-0 gap-0">
            <ItemTitle>
              <span>{place.name}</span>
              {place.isDemo && <DemoTag />}
            </ItemTitle>
            <ItemDescription>
              {[categoryName(place.category), place.locality?.name].filter(Boolean).join(', ')}
            </ItemDescription>
            <OpenStatus place={place} timeZone={timeZone} className="mt-0.5 text-sm" />
          </ItemContent>
          {place.distanceMeters !== null && (
            <span className="figures shrink-0 text-sm text-muted-foreground">{formatDistance(place.distanceMeters)}</span>
          )}
        </button>
      </Item>
      <div
        className={cn(
          'grid transition-[grid-template-rows] duration-[calc(320ms*var(--kf-speed,1))] ease-house motion-reduce:transition-none',
          chosen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden" inert={!chosen}>
          <div className="flex gap-2 px-4 pb-4 pl-17 md:px-6 md:pl-19">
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
