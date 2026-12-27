import type { AuditEntry, Page } from '@contract';
import type { Metadata } from 'next';
import { Empty } from '@/components/empty';
import { PageHead } from '@/components/page-head';
import { Pager } from '@/components/pager';
import { francs, KIND, longDay, time } from '@/lib/format';
import { pageOf } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Journal' };

const ACTIONS: Record<string, string> = {
  'driver.approved': 'a validé le dossier de',
  'driver.rejected': 'a refusé le dossier de',
  'driver.suspended': 'a suspendu',
  'driver.reinstated': 'a rétabli',
  'user.suspended': 'a fermé le compte de',
  'user.reinstated': 'a rouvert le compte de',
  'fare.changed': 'a changé le tarif',
  'ride.cancelled': 'a annulé la course',
  seed: 'a reçu les',
  'admin.created': 'a ouvert le central avec le compte de',
};
const FIELDS: Record<string, string> = {
  base: 'prise en charge',
  perKm: 'kilomètre',
  perMinute: 'minute',
  minimum: 'minimum',
  nightPercent: 'nuit',
};

export default async function AuditPage({ searchParams }: PageProps<'/journal'>) {
  const page = pageOf((await searchParams).page);
  const entries = await read<Page<AuditEntry>>('/admin/audit', { page });
  const days = Map.groupBy(entries.items, (entry) => longDay(entry.at));
  return (
    <div className="max-w-4xl p-5 lg:p-8">
      <PageHead title="Journal" lead="Chaque décision du central, dans l’ordre. Personne ne peut effacer une ligne d’ici." />
      {entries.items.length === 0 ? (
        <div className="bg-card rounded-lg border">
          <Empty title="Rien à raconter">Valider un chauffeur, changer un tarif ou annuler une course s’écrit ici.</Empty>
        </div>
      ) : (
        [...days].map(([day, items]) => (
          <section key={day} className="mb-6">
            <h2 className="mb-1 text-xl first-letter:uppercase">{day}</h2>
            <ol className="border-foreground border-t-2">
              {items.map((entry) => {
                const detail = describe(entry);
                return (
                  <li key={entry.id} className="grid grid-cols-[4rem_1fr] gap-3 border-b py-3">
                    <time dateTime={entry.at} className="meter text-lg">
                      {time(entry.at)}
                    </time>
                    <div>
                      <p>
                        <span className="font-semibold">{entry.actor}</span> {ACTIONS[entry.action] ?? entry.action}{' '}
                        <span className="font-semibold">
                          {entry.action === 'fare.changed' && entry.target
                            ? (KIND[entry.target as keyof typeof KIND] ?? entry.target).toLowerCase()
                            : entry.action === 'seed'
                              ? entry.target?.toLowerCase()
                              : entry.target}
                        </span>
                      </p>
                      {detail && <p className="text-muted-foreground">{detail}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ))
      )}
      {(page > 1 || entries.next) && (
        <Pager path="/journal" query={{}} page={page} more={entries.next !== null} total={`Page ${page}`} />
      )}
    </div>
  );
}

function describe({ action, detail }: AuditEntry): string | null {
  if (!detail) return null;
  if (action === 'fare.changed') {
    return Object.entries(detail as Record<string, { from: number; to: number }>)
      .map(([key, { from, to }]) => {
        const write = (value: number) => (key === 'nightPercent' ? `${value} %` : francs(value));
        return `${FIELDS[key] ?? key} : ${write(from)} devient ${write(to)}`;
      })
      .join(', ');
  }
  const text = detail.note ?? detail.reason;
  return typeof text === 'string' ? `« ${text} »` : null;
}
