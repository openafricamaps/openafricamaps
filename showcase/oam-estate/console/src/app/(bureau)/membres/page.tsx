import type { Metadata } from 'next';
import Link from 'next/link';
import { button, Input } from '@/components/controls';
import { Empty, Page } from '@/components/page';
import { Pager, pageOf } from '@/components/pager';
import { DemoTag, Tag } from '@/components/plate';
import { day, phone, plural, ROLE } from '@/lib/format';
import type { Member } from '@/lib/types';
import { api, me } from '@/server/api';
import { MemberActions } from './member-actions';

export const metadata: Metadata = { title: 'Membres' };

export default async function Members({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { q = '', ...rest } = await searchParams;
  const page = pageOf(rest.page);
  const [person, members] = await Promise.all([me(), api<Member[]>('GET', `/moderation/members?${new URLSearchParams({ q, page: String(page) })}`)]);
  const admin = person.role === 'admin';
  return (
    <Page
      title="Membres"
      lead="Suspendre une personne ferme ses sessions et retire ses annonces."
      tools={
        <form action="/membres" role="search" className="flex w-full gap-2 sm:w-auto">
          <Input name="q" type="search" defaultValue={q} placeholder="Nom ou téléphone" aria-label="Chercher une personne" className="sm:w-72" />
          <button type="submit" className={button('olive')}>
            Chercher
          </button>
        </form>
      }
    >
      {members.length === 0 ? (
        <Empty title="Personne à ce nom">Essayez une partie du nom, ou les derniers chiffres du téléphone.</Empty>
      ) : (
        <ul className="divide-line border-line bg-surface divide-y rounded-lg border">
          {members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
              <div className="min-w-60 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{member.name}</span>
                  {member.kind === 'agency' && <Tag>Agence</Tag>}
                  {member.role !== 'member' && <Tag tone="olive">{ROLE[member.role]}</Tag>}
                  {member.suspended && <Tag tone="stop">Compte suspendu</Tag>}
                  <DemoTag when={member.demo} />
                </p>
                <p className="text-soft">
                  {phone(member.phone)}, depuis le {day(member.since)}
                </p>
              </div>
              <p className="w-56">
                {member.listings > 0 ? (
                  <Link href={`/annonces?q=${encodeURIComponent(member.phone)}`} className="underline underline-offset-2">
                    {plural(member.listings, 'annonce')} en ligne
                  </Link>
                ) : (
                  <span className="text-soft">Aucune annonce en ligne</span>
                )}
                {member.reports > 0 && <span className="text-stop block">{plural(member.reports, 'signalement reçu', 'signalements reçus')}</span>}
              </p>
              <MemberActions member={member} self={member.id === person.id} admin={admin} />
            </li>
          ))}
        </ul>
      )}
      <Pager path="/membres" search={{ q }} page={page} more={members.length === 30} />
    </Page>
  );
}
