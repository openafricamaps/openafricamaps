import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyList, FilterLinks, PageTitle, Pagination, RowTitle, link, TableCard, type SearchParams } from '@/components/admin/parts';
import { CategoryTile } from '@/components/ui/category-tile';
import { InlineDemoTag } from '@/components/ui/demo-tag';
import { KindLabel } from '@/components/ui/kind-label';
import { PersonAvatar } from '@/components/ui/person-avatar';
import { StatusLabel } from '@/components/ui/status-label';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { categoryName } from '@/domain/categories';
import { type ContributionKind, type ContributionStatus } from '@/domain/contribution';
import { describeContribution } from '@/domain/contribution-text';
import { city } from '@/lib/env';
import { formatMoment } from '@/lib/format';
import { PAGE_SIZE, contributionList } from '@/server/contributions';
import { requirePage } from '@/server/session';

export const metadata: Metadata = { title: 'Modération' };

const STATUSES: Record<string, { name: string; status?: ContributionStatus }> = {
  attente: { name: 'En attente', status: 'pending' },
  acceptees: { name: 'Acceptées', status: 'accepted' },
  refusees: { name: 'Refusées', status: 'rejected' },
  retirees: { name: 'Retirées', status: 'withdrawn' },
};

const KINDS: Record<string, ContributionKind> = { ajouts: 'new_place', corrections: 'edit', signalements: 'report' };

export default async function QueuePage({ searchParams }: { searchParams: SearchParams }) {
  await requirePage('moderate', '/admin/moderation');
  const query = await searchParams;
  const state = typeof query.etat === 'string' && Object.hasOwn(STATUSES, query.etat) ? query.etat : 'attente';
  const kind = typeof query.genre === 'string' && Object.hasOwn(KINDS, query.genre) ? query.genre : undefined;
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const { rows, total } = await contributionList({
    status: STATUSES[state]!.status,
    kind: kind ? KINDS[kind] : undefined,
    page,
  });
  const { timeZone } = city();
  const href = (change: Record<string, string | number | undefined>) =>
    link('/admin/moderation', { etat: state === 'attente' ? undefined : state, genre: kind, ...change });

  return (
    <>
      <PageTitle>Modération</PageTitle>
      <div className="mb-5 flex flex-wrap gap-x-8 gap-y-2">
        <FilterLinks
          label="État"
          options={Object.entries(STATUSES).map(([key, { name }]) => ({
            name,
            href: href({ etat: key === 'attente' ? undefined : key }),
            active: key === state,
          }))}
        />
        <FilterLinks
          label="Genre"
          options={[
            { name: 'Tout', href: href({ genre: undefined }), active: !kind },
            ...Object.entries(KINDS).map(([key]) => ({
              name: key.replace(/^./, (c) => c.toUpperCase()),
              href: href({ genre: key }),
              active: key === kind,
            })),
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <EmptyList>
          {state === 'attente' ? 'Rien n’attend de réponse.' : 'Aucune contribution avec ces filtres.'}
        </EmptyList>
      ) : (
        <TableCard>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Lieu</TableHead>
              <TableHead scope="col">Demande</TableHead>
              <TableHead scope="col">De</TableHead>
              <TableHead scope="col">{state === 'attente' ? 'Reçue' : 'Réponse'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="min-w-60 whitespace-normal">
                  <RowTitle media={<CategoryTile category={row.category} />}>
                    <Link href={`/admin/moderation/${row.id}`} className="link font-medium">
                      {row.placeName}
                    </Link>
                    {row.isDemo && <InlineDemoTag />}
                    <span className="block text-muted-foreground">
                      {[categoryName(row.category), row.localityName].filter(Boolean).join(', ')}
                    </span>
                  </RowTitle>
                </TableCell>
                <TableCell className="min-w-52 whitespace-normal">
                  <KindLabel kind={row.kind} />
                  {row.kind !== 'new_place' && (
                    <span className="block text-muted-foreground">{describeContribution(row)}</span>
                  )}
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2.5">
                    <PersonAvatar name={row.authorName} className="size-7" />
                    {row.authorName}
                  </span>
                </TableCell>
                <TableCell className="figures">
                  {state === 'attente' ? (
                    formatMoment(row.createdAt, timeZone)
                  ) : (
                    <>
                      <StatusLabel status={row.status} />
                      <span className="block text-muted-foreground">
                        {row.reviewedAt ? `${formatMoment(row.reviewedAt, timeZone)}, ${row.reviewerName ?? 'compte supprimé'}` : ''}
                      </span>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableCard>
      )}
      <Pagination page={page} size={PAGE_SIZE} total={total} href={(to) => href({ page: to })} />
    </>
  );
}
