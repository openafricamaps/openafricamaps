import type { OrderKind, OrderRow, OrderStatus, Page } from '@contract';
import type { Metadata, Route } from 'next';
import Form from 'next/form';
import Link from 'next/link';
import { Empty, Enamel, FilterLinks, PageHead, Pager, Table } from '@/components/page';
import { DemoTag, StatusTag } from '@/components/tags';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { dayAndTime, francs, ORDER_KIND, STATUS } from '@/lib/format';
import { among, one, type Search } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Commandes' };

const STATUSES = Object.keys(STATUS) as OrderStatus[];
const KINDS = Object.keys(ORDER_KIND) as OrderKind[];

export default async function OrdersPage({ searchParams }: { searchParams: Search }) {
  const query = await searchParams;
  const status = among(query.etat, STATUSES);
  const kind = among(query.type, KINDS);
  const q = one(query.q);
  const cursor = one(query.suite);
  const page = await read<Page<OrderRow>>('/admin/orders', { status, kind, q, cursor, limit: 25 });
  const hrefOf = (change: Record<string, string | undefined>) => {
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries({ etat: status, type: kind, q, ...change })) if (value) search.set(name, value);
    return `/admin/commandes${search.size ? `?${search}` : ''}` as Route;
  };
  return (
    <>
      <PageHead title="Commandes">
        <Form action="/admin/commandes" className="flex gap-2">
          {status && <input type="hidden" name="etat" value={status} />}
          {kind && <input type="hidden" name="type" value={kind} />}
          <Input type="search" name="q" defaultValue={q} placeholder="Code, client ou commerce" aria-label="Chercher une commande" className="w-60" />
          <Button type="submit" variant="outline">
            Chercher
          </Button>
        </Form>
      </PageHead>
      <div className="mt-5 grid gap-2">
        <FilterLinks label="État" current={status} hrefOf={(etat) => hrefOf({ etat })} options={[{ value: undefined, label: 'Tous les états' }, ...STATUSES.map((value) => ({ value, label: STATUS[value] }))]} />
        <FilterLinks label="Type" current={kind} hrefOf={(type) => hrefOf({ type })} options={[{ value: undefined, label: 'Tous les types' }, ...KINDS.map((value) => ({ value, label: ORDER_KIND[value] }))]} />
      </div>
      <Enamel className="mt-5">
        {page.rows.length === 0 ? (
          <Empty motif="parcel" title="Aucune commande ne correspond">
            Changez un filtre, ou cherchez autrement.
          </Empty>
        ) : (
          <>
            <Table label="Commandes" head={['Commande', 'Trajet', 'État', { text: 'Total', right: true }]}>
              {page.rows.map((order) => (
                <tr key={order.id} className="hover:bg-muted/50">
                  <td>
                    <Link href={`/admin/commandes/${order.id}` as Route} className="focus-visible:ring-ring/60 rounded outline-none hover:underline focus-visible:ring-[3px]">
                      <span className="code text-xl">{order.code}</span>
                    </Link>
                    <span className="text-muted-foreground ml-3 whitespace-nowrap">{dayAndTime(order.createdAt)}</span>
                  </td>
                  <td>
                    <span className="font-semibold">{order.title}</span>
                    <span className="text-muted-foreground"> vers {order.dropoffLabel}</span>
                  </td>
                  <td>
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusTag status={order.status} />
                      {order.demo && <DemoTag />}
                    </span>
                  </td>
                  <td className="text-right font-semibold">{francs(order.total)}</td>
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
