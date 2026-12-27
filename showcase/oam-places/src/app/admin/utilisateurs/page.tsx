import type { Metadata } from 'next';
import { EmptyList, PageTitle, Pagination, link, table, type SearchParams } from '@/components/admin/parts';
import { PersonActions } from '@/components/admin/person-actions';
import { SearchForm } from '@/components/admin/search-form';
import { InlineDemoTag } from '@/components/ui/demo-tag';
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
        <div className={table.wrap}>
          <table className={table.root}>
            <thead className={table.head}>
              <tr>
                <th scope="col">Personne</th>
                <th scope="col">Inscrite le</th>
                <th scope="col" className="text-right">
                  Envois
                </th>
                <th scope="col" className="text-right">
                  Acceptés
                </th>
                <th scope="col">
                  <span className="sr-only">Rôle et suspension</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={table.row}>
                  <td className="min-w-52">
                    <span className="font-semibold">{row.name}</span>
                    {row.isDemo && <InlineDemoTag />}
                    {row.suspendedAt && <span className="ml-2 font-semibold text-closed">Suspendu</span>}
                    <span className="block text-muted-foreground">{row.email}</span>
                  </td>
                  <td className="figures whitespace-nowrap">{formatDate(row.createdAt, timeZone)}</td>
                  <td className="figures text-right">{row.sent}</td>
                  <td className="figures text-right">{row.accepted}</td>
                  <td className="pr-0!">
                    {row.id === me.id ? (
                      <p className="flex h-9 items-center justify-end text-muted-foreground">
                        Vous, {ROLE_NAMES[row.role].toLowerCase()}
                      </p>
                    ) : (
                      <PersonActions id={row.id} name={row.name} role={row.role} suspended={row.suspendedAt !== null} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
