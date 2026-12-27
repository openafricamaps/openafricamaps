import type { OrderRow, Page } from '@contract';
import type { Metadata, Route } from 'next';
import { Empty, Enamel, FilterLinks, PageHead, Pager, Table } from '@/components/page';
import { DemoTag, StatusTag } from '@/components/tags';
import { dayAndTime, francs } from '@/lib/format';
import { among, one, type Search } from '@/lib/query';
import { read } from '@/server/api';
import { Settle } from './settle';

export const metadata: Metadata = { title: 'Historique' };

export default async function HistoryPage({ searchParams }: { searchParams: Search }) {
  const query = await searchParams;
  const owed = among(query.argent, ['du']);
  const cursor = one(query.suite);
  const page = await read<Page<OrderRow>>('/merchant/orders', { owed: owed ? 1 : undefined, cursor, limit: 25 });
  const hrefOf = (filter: 'du' | undefined, next?: string) => {
    const search = new URLSearchParams({ ...(filter ? { argent: filter } : {}), ...(next ? { suite: next } : {}) });
    return `/commerce/commandes${search.size ? `?${search}` : ''}` as Route;
  };
  return (
    <>
      <PageHead title="Historique" note={owed ? 'Les livreurs ont reçu cet argent des clients et doivent encore vous le remettre.' : undefined}>
        <FilterLinks label="Filtrer" current={owed} hrefOf={(value) => hrefOf(value)} options={[{ value: undefined, label: 'Toutes' }, { value: 'du', label: 'Argent à recevoir' }]} />
      </PageHead>
      <Enamel className="mt-6">
        {page.rows.length === 0 ? (
          <Empty motif={owed ? 'milk' : 'rice'} title={owed ? 'Rien à recevoir' : 'Aucune commande terminée'}>
            {owed ? 'Tout l’argent des livraisons vous a été remis.' : 'Les commandes remises, refusées ou annulées se rangent ici.'}
          </Empty>
        ) : (
          <>
            <Table label="Commandes terminées" head={['Commande', 'Destination', 'État', { text: 'Vos produits', right: true }, ...(owed ? [{ text: 'Argent', right: true as const }] : [])]}>
              {page.rows.map((order) => (
                <tr key={order.id}>
                  <td>
                    <span className="code text-xl">{order.code}</span>
                    <span className="text-muted-foreground ml-3">{dayAndTime(order.createdAt)}</span>
                  </td>
                  <td>{order.dropoffLabel}</td>
                  <td>
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusTag status={order.status} />
                      {order.demo && <DemoTag />}
                    </span>
                  </td>
                  <td className="text-right font-semibold">{francs(order.itemsTotal)}</td>
                  {owed && (
                    <td className="text-right">
                      <Settle order={order.id} code={order.code} />
                    </td>
                  )}
                </tr>
              ))}
            </Table>
            <Pager shown={page.rows.length} total={page.total} next={page.next ? hrefOf(owed, page.next) : null} first={cursor ? hrefOf(owed) : null} />
          </>
        )}
      </Enamel>
    </>
  );
}
