import Link from 'next/link';
import { button } from './controls';

/** Page suivante, page précédente, en gardant la recherche. */
export function Pager({ path, search, page, more }: { path: string; search: Record<string, string | undefined>; page: number; more: boolean }) {
  if (page === 0 && !more) return null;
  const to = (next: number) => {
    const query = new URLSearchParams(Object.entries(search).filter((entry): entry is [string, string] => Boolean(entry[1])));
    if (next > 0) query.set('page', String(next));
    return `${path}${query.size ? `?${query}` : ''}`;
  };
  return (
    <nav aria-label="Pages de la liste" className="mt-6 flex justify-between">
      {page > 0 ? (
        <Link href={to(page - 1)} className={button()}>
          Plus récentes
        </Link>
      ) : (
        <span />
      )}
      {more && (
        <Link href={to(page + 1)} className={button()}>
          Plus anciennes
        </Link>
      )}
    </nav>
  );
}

export const pageOf = (value: string | undefined) => Math.max(0, Math.trunc(Number(value)) || 0);
