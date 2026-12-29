import { OpenStatus } from '@/components/places/open-status';
import { PlaceLink } from '@/components/site/pending-bar';
import { CategoryTile } from '@/components/ui/category-tile';
import { DemoTag } from '@/components/ui/demo-tag';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Skeleton } from '@/components/keyframery/skeleton';
import { categoryName } from '@/domain/categories';
import { placePath } from '@/domain/place';
import { city } from '@/lib/env';
import { openNearCenter } from '@/server/open-now';

const grid = 'mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3';

/** Des lieux ouverts à l'instant. Rien du tout si le service ne répond pas. */
export async function OpenNow() {
  const places = await openNearCenter(6);
  const { timeZone, name } = city();
  if (places.length < 3) return null;
  return (
    <section aria-labelledby="ouverts" className="pt-14 sm:pt-18">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id="ouverts" className="title flex items-center gap-2.5 text-xl">
          <span aria-hidden className="relative flex size-2.5">
            <span className="absolute inset-0 animate-ping rounded-full bg-open opacity-50 motion-reduce:hidden" />
            <span className="relative size-2.5 rounded-full bg-open" />
          </span>
          Ouvert en ce moment à {name}
        </h2>
        <PlaceLink href="/carte?ouvert=1" className="link py-2 text-sm">
          Tous les lieux ouverts
        </PlaceLink>
      </div>
      <ul className={grid}>
        {places.map((place) => (
          <li key={place.id} className="max-sm:nth-[n+5]:hidden">
            <Item asChild variant="outline" size="sm" className="h-full flex-nowrap items-start bg-card transition-shadow hover:shadow-md">
              <PlaceLink href={placePath(place)}>
                <ItemMedia>
                  <CategoryTile category={place.category} />
                </ItemMedia>
                <ItemContent className="min-w-0 gap-0">
                  <ItemTitle>
                    <span>{place.name}</span>
                    {place.isDemo && <DemoTag />}
                  </ItemTitle>
                  <ItemDescription>
                    {[categoryName(place.category), place.locality?.name].filter(Boolean).join(', ')}
                  </ItemDescription>
                  <OpenStatus place={place} timeZone={timeZone} className="mt-1 text-sm" />
                </ItemContent>
              </PlaceLink>
            </Item>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OpenNowWaiting() {
  return (
    <div aria-hidden className="pt-14 sm:pt-18">
      <Skeleton className="h-6 w-64" />
      <div className={grid}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-md" />
        ))}
      </div>
    </div>
  );
}
