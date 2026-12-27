import type { Motif } from '@contract';
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { MotifBasin } from './basin';

export function PageHead({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="sign text-2xl">{title}</h1>
        {note && <p className="text-muted-foreground mt-1.5 max-w-[80ch] text-pretty">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** Une surface émaillée. */
export function Enamel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn('bg-card rounded-xl', className)}>{children}</section>;
}

export function Empty({
  motif,
  title,
  children,
  action,
}: {
  motif: Motif;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <MotifBasin motif={motif} size={88} className="opacity-90 saturate-[.7]" />
      <h2 className="sign text-lg">{title}</h2>
      {children && <p className="text-muted-foreground max-w-[46ch]">{children}</p>}
      {action}
    </div>
  );
}

/** Des filtres qui sont de vrais liens : partageables, et sans JavaScript. */
export function FilterLinks<T extends string>({
  label,
  options,
  current,
  hrefOf,
}: {
  label: string;
  options: readonly { value: T | undefined; label: string; count?: number }[];
  current: T | undefined;
  hrefOf: (value: T | undefined) => Route;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(({ value, label: text, count: total }) => (
        <Link
          key={text}
          href={hrefOf(value)}
          aria-current={value === current ? 'page' : undefined}
          className={cn(
            'focus-visible:ring-ring/60 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold outline-none focus-visible:ring-[3px]',
            value === current
              ? 'bg-primary text-primary-foreground'
              : 'bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground',
          )}
        >
          {text}
          {total !== undefined && <span className="opacity-75">{total}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** La suite d'une liste : l'API avance par curseur. */
export function Pager({ shown, total, next, first }: { shown: number; total: number; next: Route | null; first: Route | null }) {
  return (
    <footer className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-[13px]">
      <span>
        {shown} sur {total}
      </span>
      <span className="flex gap-2">
        {first && (
          <Button asChild variant="ghost" size="sm">
            <Link href={first}>Revenir au début</Link>
          </Button>
        )}
        {next && (
          <Button asChild variant="outline" size="sm">
            <Link href={next}>Page suivante</Link>
          </Button>
        )}
      </span>
    </footer>
  );
}

/** Un tableau simple : le texte à gauche, les nombres à droite. */
export function Table({ head, children, label }: { head: (string | { text: string; right: true })[]; children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left" aria-label={label}>
        <thead className="text-muted-foreground text-xs">
          <tr>
            {head.map((cell) => {
              const right = typeof cell === 'object';
              const text = right ? cell.text : cell;
              return (
                <th key={text} scope="col" className={cn('px-5 pt-4 pb-2 font-semibold', right && 'text-right')}>
                  {text}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-t [&_td]:px-5 [&_td]:py-3">{children}</tbody>
      </table>
    </div>
  );
}
