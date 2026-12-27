import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonStyles } from '@/components/ui/button-styles';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h1 className="title text-[2rem]">{children}</h1>
      {aside}
    </div>
  );
}

/** Des filtres qui sont des liens : l'adresse de la page dit ce que l'on voit. */
export function FilterLinks({
  label,
  options,
}: {
  label: string;
  options: readonly { name: string; href: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label} className="overflow-x-auto">
      <ul className="flex gap-1">
        {options.map((option) => (
          <li key={option.href}>
            <Link
              href={option.href}
              aria-current={option.active ? 'true' : undefined}
              className={cn(
                'flex h-10 items-center rounded-md px-3 font-semibold whitespace-nowrap transition-colors',
                option.active ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
              )}
            >
              {option.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Pagination({
  page,
  size,
  total,
  href,
}: {
  page: number;
  size: number;
  total: number;
  href: (page: number) => string;
}) {
  if (total <= size) return null;
  const last = Math.ceil(total / size);
  const step = (to: number, name: string, icon: ReactNode) =>
    to < 1 || to > last ? null : (
      <Link href={href(to)} className={buttonStyles({ look: 'outline', size: 'sm' })}>
        {icon}
        {name}
      </Link>
    );
  return (
    <nav aria-label="Pages" className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <p className="figures text-muted-foreground">
        {formatNumber((page - 1) * size + 1)} à {formatNumber(Math.min(page * size, total))} sur {formatNumber(total)}
      </p>
      <div className="flex gap-2">
        {step(page - 1, 'Précédente', <ChevronLeft aria-hidden />)}
        {step(page + 1, 'Suivante', <ChevronRight aria-hidden />)}
      </div>
    </nav>
  );
}

export function EmptyList({ children }: { children: ReactNode }) {
  return <p className="border-y py-12 text-center text-muted-foreground">{children}</p>;
}

/** Styles des tableaux : des filets, pas de cadre. */
export const table = {
  wrap: '-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0',
  root: 'w-full border-collapse text-left',
  head: 'border-b text-sm text-muted-foreground [&_th]:py-2.5 [&_th]:pr-4 [&_th]:font-semibold [&_th]:whitespace-nowrap',
  row: 'border-b transition-colors hover:bg-accent/60 [&_td]:py-3 [&_td]:pr-4 [&_td]:align-top',
};

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Construit une adresse en gardant les filtres utiles. */
export function link(path: string, params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') search.set(key, String(value));
  return search.size > 0 ? `${path}?${search}` : path;
}
