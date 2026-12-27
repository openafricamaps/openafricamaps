import type { Stats } from '@contract';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DaysChart } from '@/components/charts/days';
import { Heat } from '@/components/charts/heat';
import { Empty } from '@/components/empty';
import { Choice } from '@/components/filters';
import { PageHead } from '@/components/page-head';
import { Tag } from '@/components/tag';
import { axisDay, count, distance, duration, francs, KIND } from '@/lib/format';
import { among } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Statistiques' };

export default async function StatsPage({ searchParams }: PageProps<'/statistiques'>) {
  const days = among((await searchParams).days, ['7', '90'] as const) ?? '28';
  const stats = await read<Stats>('/admin/stats', { days });
  const { totals } = stats;
  const share = (part: number) => `${Math.round((part / Math.max(1, totals.requested)) * 100)} %`;
  const most = Math.max(1, ...stats.areas.map((area) => area.rides));
  const kindRides = stats.kinds.reduce((sum, kind) => sum + kind.rides, 0);

  return (
    <div className="p-5 lg:p-8">
      <PageHead
        title="Statistiques"
        lead={
          <>
            Du {axisDay(stats.from)} au {axisDay(stats.to)}, d’après les courses enregistrées.{' '}
            {stats.demo && <Tag className="ml-1">Courses de démonstration comprises</Tag>}
          </>
        }
      >
        <Choice
          name="days"
          label="Période"
          options={[
            { value: '7', label: '7 jours' },
            { value: '', label: '28 jours' },
            { value: '90', label: '90 jours' },
          ]}
        />
      </PageHead>

      {totals.requested === 0 ? (
        <div className="bg-card rounded-lg border">
          <Empty title="Aucune course sur cette période">Choisissez une période plus longue.</Empty>
        </div>
      ) : (
        <div className="space-y-6">
          <section
            aria-label="Résumé"
            className="bg-board text-board-foreground overflow-hidden rounded-lg"
          >
            <div className="text-taxi checker" />
            <div className="grid gap-x-12 gap-y-6 p-6 lg:grid-cols-[auto_1fr]">
              <div>
                <p className="text-board-muted">Payé aux chauffeurs, en espèces</p>
                <p className="meter text-taxi text-6xl leading-none sm:text-7xl">
                  {count(totals.revenue)} <span className="text-board-muted text-2xl">FCFA</span>
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
                <Figure label="Courses terminées" value={`${count(totals.completed)} sur ${count(totals.requested)}`} />
                <Figure label="Annulées" value={`${count(totals.cancelled)} (${share(totals.cancelled)})`} />
                <Figure label="Sans chauffeur" value={`${count(totals.unserved)} (${share(totals.unserved)})`} />
                <Figure label="Attente du chauffeur" value={totals.averageWaitSeconds === null ? '–' : duration(totals.averageWaitSeconds)} />
                <Figure
                  label="Course moyenne"
                  value={
                    totals.averagePrice === null
                      ? '–'
                      : `${francs(totals.averagePrice)}, ${distance(totals.averageMeters ?? 0)}`
                  }
                />
                <Figure label="Note moyenne" value={totals.averageStars === null ? '–' : `${totals.averageStars.toLocaleString('fr-FR')} sur 5`} />
              </dl>
            </div>
          </section>

          <Panel title="Courses par jour" lead="Terminées, et celles perdues : annulées ou sans chauffeur.">
            <DaysChart days={stats.days} />
          </Panel>

          <div className="grid gap-6 2xl:grid-cols-[3fr_2fr]">
            <Panel title="Quand on commande" lead="Commandes selon le jour et l’heure de Bamako.">
              <Heat hours={stats.hours} />
            </Panel>
            <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-1">
              <Panel title="D’où l’on part" lead="Quartiers de départ les plus demandés.">
                <ol className="space-y-2.5">
                  {stats.areas.map((area) => (
                    <li key={area.name} className="grid grid-cols-[9.5rem_1fr_2.5rem] items-center gap-3">
                      <span className="truncate font-semibold" title={area.name}>
                        {area.name}
                      </span>
                      <span className="h-3">
                        <span className="bg-plot block h-full rounded-r-sm" style={{ width: `${(area.rides / most) * 100}%` }} />
                      </span>
                      <span className="meter text-right text-lg">{count(area.rides)}</span>
                    </li>
                  ))}
                </ol>
              </Panel>
              <Panel title="Moto ou taxi" lead="Courses terminées, et ce qu’elles ont rapporté.">
                <ul className="space-y-4">
                  {stats.kinds.map((kind) => (
                    <li key={kind.kind}>
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="font-semibold">{KIND[kind.kind]}</span>
                        <span>
                          <span className="meter text-xl">{count(kind.rides)}</span>{' '}
                          <span className="text-muted-foreground">courses, {francs(kind.revenue)}</span>
                        </span>
                      </div>
                      <div className="bg-muted mt-1.5 h-3 rounded-r-sm">
                        <div className="bg-plot h-full rounded-r-sm" style={{ width: `${(kind.rides / Math.max(1, kindRides)) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-board-muted text-sm">{label}</dt>
      <dd className="meter text-2xl leading-tight">{value}</dd>
    </div>
  );
}

function Panel({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <section className="bg-card min-w-0 rounded-lg border p-5">
      <h2 className="text-2xl leading-tight">{title}</h2>
      <p className="text-muted-foreground mb-4">{lead}</p>
      {children}
    </section>
  );
}
