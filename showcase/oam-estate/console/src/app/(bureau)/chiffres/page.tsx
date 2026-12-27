import type { Metadata } from 'next';
import { Page } from '@/components/page';
import { count, plural, since } from '@/lib/format';
import { summary } from '@/server/api';
import { Days } from './days';

export const metadata: Metadata = { title: 'Chiffres' };

export default async function Numbers() {
  const numbers = await summary();
  const most = Math.max(1, ...numbers.localities.map((one) => one.count));
  const recent = numbers.days.reduce((sum, one) => sum + one.count, 0);
  const facts = [
    { name: 'En ligne', value: count(numbers.published), more: `${count(numbers.rent)} à louer, ${count(numbers.sale)} à vendre` },
    {
      name: 'À relire',
      value: count(numbers.pending),
      more: numbers.oldestPending ? `La plus ancienne attend depuis ${since(numbers.oldestPending, new Date())}` : 'Personne n’attend',
    },
    { name: 'Comptes', value: count(numbers.members), more: 'Équipe comprise' },
    { name: 'Messages', value: count(numbers.messagesThisWeek), more: 'Sur sept jours' },
  ];
  return (
    <Page title="Chiffres" lead="Ce que contient la base en ce moment.">
      <dl className="border-line divide-line grid divide-y border-y sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {facts.map((fact) => (
          <div key={fact.name} className="py-5 lg:px-6 lg:first:pl-0">
            <dt className="text-soft">{fact.name}</dt>
            <dd className="text-4xl font-extrabold tracking-tight">{fact.value}</dd>
            <dd className="text-soft">{fact.more}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section>
          <h2 className="text-lg font-bold">Mises en ligne par jour</h2>
          <p className="text-soft mb-4">{plural(recent, 'annonce')} en trente jours</p>
          <Days days={numbers.days} />
        </section>
        <section>
          <h2 className="text-lg font-bold">Quartiers les plus fournis</h2>
          <p className="text-soft mb-4">Annonces en ligne</p>
          <ol className="grid gap-2.5">
            {numbers.localities.map((one) => (
              <li key={one.name} className="grid grid-cols-[9.5rem_minmax(0,1fr)_2rem] items-center gap-3">
                <span className="truncate">{one.name}</span>
                <span className="bg-olive h-3 rounded-r" style={{ width: `${(one.count / most) * 100}%` }} aria-hidden />
                <span className="text-right font-bold">{one.count}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Page>
  );
}
