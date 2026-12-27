'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Plate } from '@/components/plate';
import { plural, since } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Waiting {
  id: string;
  number: number;
  title: string;
  owner: string;
  submittedAt?: string;
  photo: string | null;
}

/** La file, la plus ancienne en tête. J et K passent d'un dossier à l'autre. */
export function Queue({ listings, total, now }: { listings: Waiting[]; total: number; now: string }) {
  const { id } = useParams<{ id?: string }>();
  const router = useRouter();
  const current = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    // Sans accolades, l'effet rendrait la promesse que Chrome donne ici, et React l'appellerait.
    current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [id]);
  useEffect(() => {
    const move = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [role=dialog], [role=menu], canvas');
      if (typing || event.ctrlKey || event.metaKey || event.altKey || !['j', 'k'].includes(event.key)) return;
      const at = listings.findIndex((one) => one.id === id);
      const next = listings[at + (event.key === 'j' ? 1 : -1)];
      if (next) router.push(`/relecture/${next.id}`);
    };
    addEventListener('keydown', move);
    return () => removeEventListener('keydown', move);
  }, [id, listings, router]);

  return (
    <aside aria-label="Annonces à relire" className="border-line lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-r">
      <p className="text-soft px-4 pt-5 pb-2 max-lg:sr-only">
        {plural(total, 'annonce attend', 'annonces attendent')}. <kbd className="font-semibold">J</kbd> et <kbd className="font-semibold">K</kbd> pour passer.
      </p>
      <ol className="flex gap-1 overflow-x-auto p-2 lg:block">
        {listings.map((one) => (
          <li key={one.id} className="shrink-0">
            <Link
              ref={one.id === id ? current : undefined}
              href={`/relecture/${one.id}`}
              aria-current={one.id === id ? 'true' : undefined}
              className={cn('flex items-center gap-3 rounded-lg p-2', one.id === id ? 'bg-surface outline-line outline-1' : 'hover:bg-sunk')}
            >
              {one.photo ? <img src={one.photo} alt="" className="bg-sunk h-14 w-16 rounded object-cover" /> : <span className="bg-sunk h-14 w-16 rounded" />}
              <span className="min-w-0 max-lg:sr-only">
                <span className="line-clamp-2 leading-snug font-semibold">{one.title}</span>
                <span className="text-soft block truncate text-sm">
                  {one.submittedAt && `${since(one.submittedAt, new Date(now))}, `}
                  {one.owner}
                </span>
              </span>
              <Plate className="lg:hidden">{one.number}</Plate>
            </Link>
          </li>
        ))}
      </ol>
    </aside>
  );
}
