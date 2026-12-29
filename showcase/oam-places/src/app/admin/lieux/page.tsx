import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyList, FilterLinks, PageTitle, Pagination, RowTitle, link, TableCard, type SearchParams } from '@/components/admin/parts';
import { PlaceActions } from '@/components/admin/place-actions';
import { SearchForm } from '@/components/admin/search-form';
import { Badge } from '@/components/ui/badge';
import { CategoryTile } from '@/components/ui/category-tile';
import { InlineDemoTag } from '@/components/ui/demo-tag';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { categoryName } from '@/domain/categories';
import { placePath } from '@/domain/place';
import { city } from '@/lib/env';
import { formatDate } from '@/lib/format';
import { guidePlaces, type PlaceFilter } from '@/server/admin';
import { PAGE_SIZE } from '@/server/contributions';
import { requirePage } from '@/server/session';

export const metadata: Metadata = { title: 'Lieux' };

const STATES: Record<string, { name: string; kind: PlaceFilter }> = {
  ajoutes: { name: 'Ajoutés', kind: 'added' },
  corriges: { name: 'Corrigés', kind: 'corrected' },
  retires: { name: 'Retirés', kind: 'hidden' },
};

export default async function PlacesPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePage('managePlaces', '/admin/lieux');
  const query = await searchParams;
  const state = typeof query.etat === 'string' && Object.hasOwn(STATES, query.etat) ? query.etat : undefined;
  const text = typeof query.q === 'string' ? query.q.trim().slice(0, 80) || undefined : undefined;
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const { rows, total } = await guidePlaces({ kind: state ? STATES[state]!.kind : undefined, text, page });
  const { timeZone } = city();

  return (
    <>
      <PageTitle>Lieux du guide</PageTitle>
      <p className="-mt-4 mb-6 max-w-[70ch] text-muted-foreground">
        Les lieux ajoutés, corrigés ou retirés ici. Les autres viennent d’OpenAfricaMaps et se retirent depuis un
        signalement.
      </p>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <FilterLinks
          label="État"
          options={[
            { name: 'Tous', href: link('/admin/lieux', { q: text }), active: !state },
            ...Object.entries(STATES).map(([key, { name }]) => ({
              name,
              href: link('/admin/lieux', { etat: key, q: text }),
              active: key === state,
            })),
          ]}
        />
        <SearchForm action="/admin/lieux" label="Chercher un lieu" text={text} keep={{ etat: state }} />
      </div>
      {rows.length === 0 ? (
        <EmptyList>{text ? `Aucun lieu nommé « ${text} ».` : 'Aucun lieu ici pour l’instant.'}</EmptyList>
      ) : (
        <TableCard>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Lieu</TableHead>
              <TableHead scope="col">Quartier</TableHead>
              <TableHead scope="col">État</TableHead>
              <TableHead scope="col">Changé le</TableHead>
              <TableHead scope="col">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const id = row.oamId ?? row.id;
              const hidden = row.status === 'hidden';
              return (
                <TableRow key={row.id}>
                  <TableCell className="min-w-60 whitespace-normal">
                    <RowTitle media={<CategoryTile category={row.category} />}>
                      <Link href={placePath({ id, name: row.name })} className="link font-medium">
                        {row.name}
                      </Link>
                      {row.isDemo && <InlineDemoTag />}
                      <span className="block text-muted-foreground">{categoryName(row.category)}</span>
                    </RowTitle>
                  </TableCell>
                  <TableCell>{row.localityName ?? 'Inconnu'}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      data-tone={hidden ? 'hibiscus' : row.oamId ? 'or' : 'feuille'}
                      className="border-tone-line bg-tone-wash text-tone"
                    >
                      {hidden ? 'Retiré' : row.oamId ? 'Corrigé' : 'Ajouté'}
                    </Badge>
                  </TableCell>
                  <TableCell className="figures">{formatDate(row.updatedAt, timeZone)}</TableCell>
                  <TableCell>
                    <PlaceActions id={id} name={row.name} hidden={hidden} corrected={row.oamId !== null} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </TableCard>
      )}
      <Pagination
        page={page}
        size={PAGE_SIZE}
        total={total}
        href={(to) => link('/admin/lieux', { etat: state, q: text, page: to })}
      />
    </>
  );
}
