import type { Sales } from '@contract';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { Bars } from '@/components/bars';
import { Figures } from '@/components/figures';
import { Empty, Enamel, FilterLinks, PageHead } from '@/components/page';
import { Ranking } from '@/components/ranking';
import { axisDay, count, duration, francs, plural } from '@/lib/format';
import { among, type Search } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Ventes' };

export default async function SalesPage({ searchParams }: { searchParams: Search }) {
  const month = among((await searchParams).jours, ['30']);
  const sales = await read<Sales>('/merchant/sales', { days: month ? 30 : 7 });
  return (
    <>
      <PageHead title="Ventes" note="Vos produits remis aux clients. Les frais de livraison vont au livreur et ne sont pas comptés ici.">
        <FilterLinks label="Période" current={month} hrefOf={(value) => `/commerce/ventes${value ? `?jours=${value}` : ''}` as Route} options={[{ value: undefined, label: '7 jours' }, { value: '30', label: '30 jours' }]} />
      </PageHead>
      <div className="mt-6 grid gap-5">
        <Figures
          items={[
            { label: 'Vendu', value: francs(sales.amount), note: plural(sales.count, 'commande') },
            { label: 'Commande moyenne', value: francs(Math.round(sales.average)) },
            { label: 'Préparation', value: sales.prepSeconds === null ? '…' : duration(sales.prepSeconds), note: 'de «\u00a0accepter\u00a0» à «\u00a0c’est prêt\u00a0»' },
            {
              label: 'Chez les livreurs',
              value: francs(sales.owed),
              note: sales.owed ? (
                <Link href="/commerce/commandes?argent=du" className="text-accent-foreground font-semibold underline underline-offset-4">
                  Voir le détail
                </Link>
              ) : (
                'Tout vous a été remis'
              ),
            },
          ]}
        />
        {sales.count === 0 ? (
          <Enamel>
            <Empty motif="sack" title="Aucune vente sur cette période">
              Les commandes remises aux clients se comptent ici, jour par jour.
            </Empty>
          </Enamel>
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Enamel className="p-6">
              <h2 className="sign mb-4 text-lg">Jour par jour</h2>
              <Bars name="Ventes par jour" money every={month ? 5 : 1} rows={sales.days.map(({ day, amount, count: orders }) => ({ label: axisDay(day), full: axisDay(day), value: amount, note: plural(orders, 'commande') }))} />
            </Enamel>
            <Enamel className="p-6">
              <h2 className="sign mb-4 text-lg">Ce qui part le plus</h2>
              <Ranking label="Produits les plus vendus" rows={sales.products.slice(0, 7).map(({ name, amount, quantity }) => ({ name, value: amount, text: francs(amount), note: `${count(quantity)} vendu${quantity > 1 ? 's' : ''}` }))} />
            </Enamel>
            <Enamel className="p-6 xl:col-span-2">
              <h2 className="sign mb-4 text-lg">À quelle heure on commande</h2>
              <Bars name="Commandes par heure" height={180} every={3} rows={sales.hours.map((value, hour) => ({ label: `${hour}h`, full: `De ${hour} h à ${hour + 1} h`, value }))} />
              {sales.refused > 0 && <p className="text-muted-foreground mt-4">{plural(sales.refused, 'commande refusée', 'commandes refusées')} sur la période.</p>}
            </Enamel>
          </div>
        )}
      </div>
    </>
  );
}
