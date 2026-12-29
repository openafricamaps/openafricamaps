import type { Metadata } from 'next';
import { EmptyList, PageTitle, Pagination, RowTitle, link, TableCard, type SearchParams } from '@/components/admin/parts';
import { PersonActions } from '@/components/admin/person-actions';
import { SearchForm } from '@/components/admin/search-form';
import { Badge } from '@/components/ui/badge';
import { InlineDemoTag } from '@/components/ui/demo-tag';
import { PersonAvatar } from '@/components/ui/person-avatar';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ROLE_NAMES } from '@/domain/roles';
import { city } from '@/lib/env';
import { formatDate } from '@/lib/format';
import { people } from '@/server/admin';
import { PAGE_SIZE } from '@/server/contributions';
import { requirePage } from '@/server/session';

export const metadata: Metadata = { title: 'Personnes' };

export default async function PeoplePage({ searchParams }: { searchParams: SearchParams }) {
  const me = await requirePage('manageUsers', '/admin/utilisateurs');
  const query = await searchParams;
  const text = typeof query.q === 'string' ? query.q.trim().slice(0, 80) || undefined : undefined;
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const { rows, total } = await people({ text, page });
  const { timeZone } = city();

  return (
    <>
      <PageTitle aside={<SearchForm action="/admin/utilisateurs" label="Chercher un nom, un e-mail" text={text} />}>
        Personnes
      </PageTitle>
      {rows.length === 0 ? (
        <EmptyList>Personne ne correspond à « {text} ».</EmptyList>
      ) : (
        <TableCard>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Personne</TableHead>
              <TableHead scope="col">Inscrite le</TableHead>
              <TableHead scope="col" className="text-right">
                Envois
              </TableHead>
              <TableHead scope="col" className="text-right">
                Acceptés
              </TableHead>
              <TableHead scope="col">
                <span className="sr-only">Rôle et suspension</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="min-w-60 whitespace-normal">
                  <RowTitle media={<PersonAvatar name={row.name} />}>
                    <span className="font-medium">{row.name}</span>
                    {row.isDemo && <InlineDemoTag />}
                    {row.suspendedAt && (
                      <Badge variant="outline" data-tone="hibiscus" className="ml-2 border-tone-line bg-tone-wash text-tone">
                        Suspendu
                      </Badge>
                    )}
                    <span className="block text-muted-foreground">{row.email}</span>
                  </RowTitle>
                </TableCell>
                <TableCell className="figures">{formatDate(row.createdAt, timeZone)}</TableCell>
                <TableCell className="figures text-right">{row.sent}</TableCell>
                <TableCell className="figures text-right">{row.accepted}</TableCell>
                <TableCell>
                  {row.id === me.id ? (
                    <p className="flex h-9 items-center justify-end text-muted-foreground">
                      Vous, {ROLE_NAMES[row.role].toLowerCase()}
                    </p>
                  ) : (
                    <PersonActions id={row.id} name={row.name} role={row.role} suspended={row.suspendedAt !== null} />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </TableCard>
      )}
      <Pagination
        page={page}
        size={PAGE_SIZE}
        total={total}
        href={(to) => link('/admin/utilisateurs', { q: text, page: to })}
      />
    </>
  );
}
