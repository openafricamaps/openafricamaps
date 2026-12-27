import type { AdminUser, Me, Page } from '@contract';
import type { Metadata } from 'next';
import { Empty } from '@/components/empty';
import { Choice, SearchBox } from '@/components/filters';
import { PageHead } from '@/components/page-head';
import { Pager } from '@/components/pager';
import { Tag } from '@/components/tag';
import { count, phone, plural, ROLE, shortDate } from '@/lib/format';
import { among, one, pageOf } from '@/lib/query';
import { cn } from '@/lib/utils';
import { read } from '@/server/api';
import { Suspend } from './suspend';

export const metadata: Metadata = { title: 'Comptes' };

export default async function UsersPage({ searchParams }: PageProps<'/comptes'>) {
  const params = await searchParams;
  const query = { q: one(params.q), role: among(params.role, ['client', 'driver', 'admin'] as const) };
  const page = pageOf(params.page);
  const [users, me] = await Promise.all([
    read<Page<AdminUser> & { total: number }>('/admin/users', { ...query, page }),
    read<Me>('/me'),
  ]);
  return (
    <div className="p-5 lg:p-8">
      <PageHead title="Comptes" lead={plural(users.total, 'compte')}>
        <SearchBox label="Chercher un compte" placeholder="Nom ou téléphone" />
      </PageHead>
      <Choice
        name="role"
        label="Rôle"
        options={[
          { value: '', label: 'Tous' },
          { value: 'client', label: 'Clients' },
          { value: 'driver', label: 'Chauffeurs' },
          { value: 'admin', label: 'Central' },
        ]}
      />
      <div className="bg-card mt-4 overflow-hidden rounded-lg border">
        {users.items.length === 0 ? (
          <Empty title="Aucun compte ne correspond">Cherchez un autre nom ou un autre numéro.</Empty>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left">
              <thead className="text-muted-foreground text-sm">
                <tr className="[&>th]:px-5 [&>th]:py-3 [&>th]:font-semibold">
                  <th scope="col">Personne</th>
                  <th scope="col">Téléphone</th>
                  <th scope="col">Rôle</th>
                  <th scope="col" className="text-right">
                    Courses
                  </th>
                  <th scope="col">Depuis</th>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.items.map((user) => (
                  <tr key={user.id} className="border-t [&>td]:h-14 [&>td]:px-5">
                    <td>
                      <span className={cn('font-semibold', user.suspended && 'text-muted-foreground line-through')}>{user.name}</span>
                      {user.suspended && <span className="text-destructive ml-2 text-sm font-semibold">Fermé</span>}
                      {user.demo && <Tag className="ml-2">Démo</Tag>}
                    </td>
                    <td className="meter text-lg">{phone(user.phone)}</td>
                    <td>{ROLE[user.role]}</td>
                    <td className="meter text-right text-lg">{count(user.rides)}</td>
                    <td className="text-muted-foreground">{shortDate(user.createdAt)}</td>
                    <td className="text-right">
                      {user.id === me.id ? (
                        <span className="text-muted-foreground text-sm">Vous</span>
                      ) : (
                        <Suspend id={user.id} name={user.name} suspended={user.suspended} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(page > 1 || users.next) && (
          <div className="border-t">
            <Pager path="/comptes" query={query} page={page} more={users.next !== null} total={`Page ${page}`} />
          </div>
        )}
      </div>
    </div>
  );
}
