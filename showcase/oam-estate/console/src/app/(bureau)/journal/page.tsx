import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, Page } from '@/components/page';
import { Pager, pageOf } from '@/components/pager';
import { ACTION, moment, ROLE } from '@/lib/format';
import type { Entry, Role } from '@/lib/types';
import { api } from '@/server/api';

export const metadata: Metadata = { title: 'Journal' };

export default async function Journal({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = pageOf((await searchParams).page);
  const entries = await api<Entry[]>('GET', `/moderation/journal?page=${page}`);
  return (
    <Page title="Journal" lead="Chaque décision de l’équipe, avec sa raison. Rien ne s’efface d’ici.">
      {entries.length === 0 ? (
        <Empty title="Aucune décision">Publiez ou refusez une annonce : la décision s’écrira ici.</Empty>
      ) : (
        <ol className="divide-line border-line bg-surface divide-y rounded-lg border">
          {entries.map((entry) => (
            <li key={entry.id} className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <time dateTime={entry.createdAt} className="text-soft">
                {moment(entry.createdAt)}
              </time>
              <div>
                <p>
                  <strong>{entry.actor}</strong> {ACTION[entry.action] ?? entry.action}{' '}
                  {entry.listingId ? (
                    <Link href={`/annonces/${entry.listingId}`} className="font-semibold underline underline-offset-2">
                      {entry.target.toLowerCase()}
                    </Link>
                  ) : (
                    <strong>{entry.target}</strong>
                  )}
                </p>
                {entry.note && <p className="text-soft">{entry.action === 'member.role' ? ROLE[entry.note as Role] : `« ${entry.note} »`}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
      <Pager path="/journal" search={{}} page={page} more={entries.length === 30} />
    </Page>
  );
}
