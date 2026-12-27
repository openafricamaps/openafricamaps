import type { AdminUser, Page, Role } from '@contract';
import type { Metadata, Route } from 'next';
import Form from 'next/form';
import { Empty, Enamel, FilterLinks, PageHead, Pager, Table } from '@/components/page';
import { DemoTag, Tag } from '@/components/tags';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { phone, plural, ROLE, shortDate } from '@/lib/format';
import { among, one, type Search } from '@/lib/query';
import { me, read } from '@/server/api';
import { Suspend } from './suspend';

export const metadata: Metadata = { title: 'Comptes' };
const ROLES = Object.keys(ROLE) as Role[];

export default async function UsersPage({ searchParams }: { searchParams: Search }) {
  const query = await searchParams;
  const role = among(query.role, ROLES);
  const q = one(query.q);
  const cursor = one(query.suite);
  const [page, self] = await Promise.all([read<Page<AdminUser>>('/admin/users', { role, q, cursor, limit: 25 }), me()]);
  const hrefOf = (change: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries({ role, q, ...change })) if (value) search.set(name, value);
    return `/admin/comptes${search.size ? `?${search}` : ''}` as Route;
  };
  return (
    <>
      <PageHead title="Comptes">
        <Form action="/admin/comptes" className="flex gap-2">
          {role && <input type="hidden" name="role" value={role} />}
          <Input type="search" name="q" defaultValue={q} placeholder="Nom ou téléphone" aria-label="Chercher un compte" className="w-56" />
          <Button type="submit" variant="outline">
            Chercher
          </Button>
        </Form>
      </PageHead>
      <div className="mt-5">
        <FilterLinks label="Métier" current={role} hrefOf={(value) => hrefOf({ role: value })} options={[{ value: undefined, label: 'Tous' }, ...ROLES.map((value) => ({ value, label: `${ROLE[value]}${value === 'admin' ? '' : 's'}` }))]} />
      </div>
      <Enamel className="mt-5">
        {page.rows.length === 0 ? (
          <Empty motif="onion" title="Personne ne correspond">
            Cherchez par le nom, ou par les derniers chiffres du téléphone.
          </Empty>
        ) : (
          <>
            <Table label="Comptes" head={['Personne', 'Métier', 'Inscription', { text: 'Accès', right: true }]}>
              {page.rows.map((user) => (
                <tr key={user.id}>
                  <td>
                    <span className="flex items-center gap-2 font-semibold">
                      {user.name} {user.demo && <DemoTag />}
                    </span>
                    <span className="text-muted-foreground block">{phone(user.phone)}</span>
                  </td>
                  <td>
                    {ROLE[user.role]}
                    {user.orders > 0 && <span className="text-muted-foreground block">{plural(user.orders, 'commande')}</span>}
                  </td>
                  <td className="text-muted-foreground">{shortDate(user.createdAt)}</td>
                  <td>
                    <span className="flex items-center justify-end gap-3">
                      {user.suspended && <Tag tone="bad">Suspendu</Tag>}
                      {user.id !== self.id && <Suspend id={user.id} name={user.name} suspended={user.suspended} />}
                    </span>
                  </td>
                </tr>
              ))}
            </Table>
            <Pager shown={page.rows.length} total={page.total} next={page.next ? hrefOf({ suite: page.next }) : null} first={cursor ? hrefOf({}) : null} />
          </>
        )}
      </Enamel>
    </>
  );
}
