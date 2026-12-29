import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonStyles } from '@/components/ui/button-styles';
import { Card } from '@/components/ui/card';
import { Empty, EmptyDescription } from '@/components/ui/empty';
import { IconTile } from '@/components/ui/icon-tile';
import { Table } from '@/components/ui/table';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <h1 className="title text-2xl">{children}</h1>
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
              className={buttonStyles(
                { look: 'quiet', size: 'sm' },
                cn(option.active && 'bg-accent text-accent-foreground'),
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
      <p className="figures text-sm text-muted-foreground">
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
  return (
    <Empty className="border border-solid bg-card">
      <IconTile className="size-12 rounded-xl [&_svg]:size-6">
        <Inbox />
      </IconTile>
      <EmptyDescription>{children}</EmptyDescription>
    </Empty>
  );
}

/** Un tableau dans sa carte. Trop large pour l'écran, il défile dans la carte, pas dans la page. */
export function TableCard({ children }: { children: ReactNode }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <Table className="[&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_th]:px-4 [&_th]:text-muted-foreground [&_thead]:bg-secondary">{children}</Table>
    </Card>
  );
}

/** Le début d'une ligne : une image, puis le nom et ce qui le précise. */
export function RowTitle({ media, children }: { media: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      {media}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Construit une adresse en gardant les filtres utiles. */
export function link(path: string, params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') search.set(key, String(value));
  return search.size > 0 ? `${path}?${search}` : path;
}
