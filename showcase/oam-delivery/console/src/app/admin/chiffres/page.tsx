import type { AdminStats } from '@contract';
import type { Metadata, Route } from 'next';
import { Bars } from '@/components/bars';
import { Figures } from '@/components/figures';
import { Empty, Enamel, FilterLinks, PageHead } from '@/components/page';
import { Ranking } from '@/components/ranking';
import { axisDay, count, duration, francs, ORDER_KIND, plural, VEHICLE } from '@/lib/format';
import { among, type Search } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Chiffres' };

export default async function StatsPage({ searchParams }: { searchParams: Search }) {
  const week = among((await searchParams).jours, ['7']);
  const stats = await read<AdminStats>('/admin/stats', { days: week ? 7 : 30 });
  const share = stats.ended ? Math.round((stats.delivered / stats.ended) * 100) : null;
  return (
    <>
      <PageHead title="Chiffres" note="Commandes terminées sur la période. Les données de démonstration sont comptées avec les autres.">
        <FilterLinks label="Période" current={week} hrefOf={(value) => `/admin/chiffres${value ? `?jours=${value}` : ''}` as Route} options={[{ value: '7', label: '7 jours' }, { value: undefined, label: '30 jours' }]} />
      </PageHead>
      <div className="mt-6 grid gap-5">
        <Figures
          items={[
            { label: 'Remises', value: count(stats.delivered), note: share === null ? undefined : `${share} % des commandes terminées` },
            { label: 'De la commande à la remise', value: stats.medianSeconds === null ? '…' : duration(stats.medianSeconds), note: 'La moitié va plus vite' },
            { label: 'Gagné par les livreurs', value: francs(stats.fees) },
            { label: 'Vendu par les commerces', value: francs(stats.sales) },
          ]}
        />
        {stats.ended === 0 ? (
          <Enamel>
            <Empty motif="parcel" title="Aucune commande terminée sur cette période" />
          </Enamel>
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="grid gap-5">
              <Enamel className="p-6">
                <h2 className="sign mb-4 text-lg">Commandes remises par jour</h2>
                <Bars
                  name="Commandes remises par jour"
                  every={week ? 1 : 5}
                  rows={stats.days.map(({ day, delivered, other, fees }) => ({
                    label: axisDay(day),
                    full: axisDay(day),
                    value: delivered,
                    note: `${francs(fees)} de livraison${other ? `, ${plural(other, 'non remise', 'non remises')}` : ''}`,
                  }))}
                />
              </Enamel>
              <Enamel className="grid gap-x-12 gap-y-8 p-6 sm:grid-cols-2">
                <section aria-label="Ce que l’on porte">
                  <h2 className="sign mb-4 text-lg">Ce que l’on porte</h2>
                  <Ranking label="Types de commande" rows={stats.byKind.map(({ kind, count: value }) => ({ name: ORDER_KIND[kind], value, text: count(value) }))} />
                </section>
                <section aria-label="Avec quoi">
                  <h2 className="sign mb-4 text-lg">Avec quoi</h2>
                  <Ranking label="Véhicules" rows={stats.byVehicle.map(({ vehicle, count: value }) => ({ name: VEHICLE[vehicle], value, text: count(value) }))} />
                </section>
              </Enamel>
            </div>
            <Enamel className="p-6">
              <h2 className="sign mb-4 text-lg">Où l’on livre</h2>
              <Ranking label="Quartiers d’arrivée" rows={stats.byArea.slice(0, 13).map(({ area, count: value }) => ({ name: area, value, text: count(value) }))} />
            </Enamel>
          </div>
        )}
      </div>
    </>
  );
}
