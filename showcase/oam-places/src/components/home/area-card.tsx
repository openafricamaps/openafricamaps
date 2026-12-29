import Link from 'next/link';
import { CategoryIcon } from '@/components/ui/icons';
import { CATEGORIES, isCategory, sectionOf } from '@/domain/categories';
import { toneOf, type Tone } from '@/domain/tones';
import { at } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import type { LocalityMix } from '@/server/guide-index';

/** Les cinq familles les plus présentes ; le reste reste neutre. */
function shares(mix: LocalityMix['mix']) {
  const byTone = new Map<Tone, number>();
  for (const { category, count } of mix) byTone.set(toneOf(category), (byTone.get(toneOf(category)) ?? 0) + count);
  const sorted = [...byTone].sort(([, a], [, b]) => b - a);
  return { main: sorted.slice(0, 5), rest: sorted.slice(5).reduce((sum, [, count]) => sum + count, 0) };
}

/** Un quartier et ce qu'on y trouve : la barre montre la part de chaque famille. */
export function AreaCard({ area }: { area: LocalityMix }) {
  const top = area.mix.slice(0, 3);
  const { main, rest } = shares(area.mix);
  return (
    <Link
      href={`/carte?quartier=${area.id}&centre=${at(area.center)}&zoom=14.5`}
      className="flex h-full flex-col rounded-xl border bg-card p-4 transition-shadow hover:shadow-md"
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{area.name}</span>
        <span className="figures shrink-0 text-sm text-muted-foreground">{formatNumber(area.count)} lieux</span>
      </span>
      <span aria-hidden className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {main.map(([tone, count]) => (
          <span key={tone} data-tone={tone} style={{ flexGrow: count }} className="basis-0 bg-tone" />
        ))}
        {rest > 0 && <span style={{ flexGrow: rest }} className="basis-0 bg-border" />}
      </span>
      <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {top.map(({ category, count }) => (
          <span key={category} className="inline-flex items-center gap-1.5">
            <span data-tone={toneOf(category)} className="text-tone">
              <CategoryIcon category={category} className="size-4" />
            </span>
            <span className="figures">{formatNumber(count)}</span>
            <span className="sr-only">{isCategory(category) ? CATEGORIES[category].many : sectionOf(category)?.name}</span>
          </span>
        ))}
      </span>
    </Link>
  );
}
