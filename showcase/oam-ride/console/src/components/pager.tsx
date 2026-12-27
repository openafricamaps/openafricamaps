import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** « Précédent » et « Suivant », en gardant les filtres de l'adresse. */
export function Pager({
  path,
  query,
  page,
  more,
  total,
}: {
  path: string;
  query: Record<string, string | undefined>;
  page: number;
  more: boolean;
  total?: string;
}) {
  const to = (next: number) => ({
    pathname: path,
    query: Object.fromEntries(
      Object.entries({ ...query, page: next > 1 ? String(next) : undefined }).filter(([, value]) => value),
    ),
  });
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 px-5 py-3">
      <p className="text-muted-foreground text-sm">{total}</p>
      <div className="flex items-center gap-2">
        {page > 1 && (
          <Button asChild variant="outline" className="h-10">
            <Link href={to(page - 1)}>
              <ChevronLeft aria-hidden /> Plus récentes
            </Link>
          </Button>
        )}
        {more && (
          <Button asChild variant="outline" className="h-10">
            <Link href={to(page + 1)}>
              Plus anciennes <ChevronRight aria-hidden />
            </Link>
          </Button>
        )}
      </div>
    </nav>
  );
}
