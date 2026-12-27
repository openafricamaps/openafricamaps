import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FilterLinks, PageTitle, link, type SearchParams } from '@/components/admin/parts';
import { WeeklyChart } from '@/components/admin/weekly-chart';
import { categoryName } from '@/domain/categories';
import { formatHours, formatNumber, plural } from '@/lib/format';
import { STATISTICS_WEEKS, statistics } from '@/server/admin';
import { requirePage } from '@/server/session';

export const metadata: Metadata = { title: 'Vue d’ensemble' };

const PERIODS = [
  { days: 30, name: '30 jours' },
  { days: 90, name: '90 jours' },
  { days: 365, name: 'Un an' },
];

export default async function OverviewPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePage('readStatistics', '/admin');
  const asked = Number((await searchParams).periode);
  const days = PERIODS.find((period) => period.days === asked)?.days ?? 90;
  const stats = await statistics(days);
  const answered = stats.accepted + stats.rejected;

  return (
    <>
      <PageTitle
        aside={
          <FilterLinks
            label="Période"
            options={PERIODS.map((period) => ({
              name: period.name,
              href: link('/admin', { periode: period.days === 90 ? undefined : period.days }),
              active: period.days === days,
            }))}
          />
        }
      >
        Vue d’ensemble
      </PageTitle>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-7 border-y py-6 lg:grid-cols-4">
        <Figure
          name="En attente"
          value={formatNumber(stats.pending)}
          detail={
            stats.oldestPendingHours === null ? (
              'La file est vide'
            ) : (
              <Link href="/admin/moderation" className="link">
                La plus ancienne : {formatHours(stats.oldestPendingHours)}
              </Link>
            )
          }
        />
        <Figure
          name="Reçues"
          value={formatNumber(stats.received)}
          detail={`de ${plural(stats.contributors, 'personne')}`}
        />
        <Figure
          name="Acceptées"
          value={answered > 0 ? `${Math.round((stats.accepted / answered) * 100)} %` : '–'}
          detail={answered > 0 ? `${stats.accepted} sur ${plural(answered, 'réponse')}` : 'Aucune réponse'}
        />
        <Figure
          name="Délai de réponse"
          value={stats.medianReviewHours === null ? '–' : formatHours(stats.medianReviewHours)}
          detail="Une réponse sur deux est plus rapide"
        />
      </dl>

      <section aria-labelledby="titre-semaines" className="mt-10">
        <h2 id="titre-semaines" className="text-lg font-semibold">
          Contributions reçues par semaine, depuis {STATISTICS_WEEKS} semaines
        </h2>
        <div className="mt-4">
          <WeeklyChart weeks={stats.weeks} />
        </div>
      </section>

      <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
        <Ranking
          title="Par catégorie"
          rows={stats.categories.map((row) => ({ name: categoryName(row.category), value: row.total }))}
        />
        <Ranking title="Par quartier" rows={stats.localities.map((row) => ({ name: row.name, value: row.total }))} />
        <section aria-labelledby="titre-personnes">
          <h2 id="titre-personnes" className="text-lg font-semibold">
            Qui contribue
          </h2>
          {stats.topContributors.length === 0 ? (
            <p className="mt-3 text-muted-foreground">Personne sur cette période.</p>
          ) : (
            <table className="mt-3 w-full text-left">
              <thead className="border-b text-sm text-muted-foreground [&_th]:pb-2 [&_th]:font-semibold">
                <tr>
                  <th scope="col">Nom</th>
                  <th scope="col" className="text-right">
                    Envoyées
                  </th>
                  <th scope="col" className="text-right">
                    Acceptées
                  </th>
                </tr>
              </thead>
              <tbody className="figures">
                {stats.topContributors.map((person, i) => (
                  <tr key={i} className="border-b [&_td]:py-2 [&_td]:text-right">
                    <th scope="row" className="font-normal">
                      {person.name}
                    </th>
                    <td>{person.sent}</td>
                    <td>{person.accepted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section aria-labelledby="titre-guide" className="mt-12 border-t pt-6">
        <h2 id="titre-guide" className="text-lg font-semibold">
          Ce que le guide ajoute à OpenAfricaMaps, depuis le début
        </h2>
        <p className="mt-2">
          {[
            [stats.placesAdded, 'lieu ajouté', 'lieux ajoutés', 'ajoutes'],
            [stats.placesCorrected, 'fiche corrigée', 'fiches corrigées', 'corriges'],
            [stats.placesHidden, 'lieu retiré', 'lieux retirés', 'retires'],
          ].map(([value, one, many, filter], i) => (
            <span key={filter}>
              {i > 0 && ', '}
              <Link href={`/admin/lieux?etat=${filter}`} className="link">
                {plural(Number(value), String(one), String(many))}
              </Link>
            </span>
          ))}
          .
        </p>
      </section>
    </>
  );
}

function Figure({ name, value, detail }: { name: string; value: string; detail: ReactNode }) {
  return (
    <div>
      <dt className="font-semibold text-muted-foreground">{name}</dt>
      <dd>
        <span className="title figures mt-1.5 block text-[2.5rem] leading-none">{value}</span>
        <span className="mt-2 block text-sm text-muted-foreground">{detail}</span>
      </dd>
    </div>
  );
}

/** Un classement en barres : une seule teinte, la valeur écrite au bout. */
function Ranking({ title, rows }: { title: string; rows: { name: string; value: number }[] }) {
  const most = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-muted-foreground">Rien sur cette période.</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((row) => (
            <li key={row.name}>
              <span className="flex justify-between gap-3">
                <span className="truncate">{row.name}</span>
                <span className="figures font-semibold">{row.value}</span>
              </span>
              <span aria-hidden className="mt-1 block h-1.5 rounded-r-[3px] bg-muted">
                <span
                  className="block h-full rounded-r-[3px] bg-[var(--chart-1)]"
                  style={{ width: `${(row.value / most) * 100}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
