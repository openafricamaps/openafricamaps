import type { Metadata } from 'next';
import Link from 'next/link';
import { button, Input } from '@/components/controls';
import { Empty, Page } from '@/components/page';
import { Pager, pageOf } from '@/components/pager';
import { DemoTag, Plate, Tag } from '@/components/plate';
import { DEAL, KIND, plural, price, STATUS } from '@/lib/format';
import type { Page as Found, Status } from '@/lib/types';
import { cn } from '@/lib/utils';
import { api } from '@/server/api';
import { photo } from '@/server/config';

export const metadata: Metadata = { title: 'Annonces' };

const FILTERS: (Status | '')[] = ['', 'published', 'pending', 'paused', 'rejected', 'suspended', 'expired', 'closed', 'draft'];

export default async function Listings({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const { q = '', status = '', ...rest } = await searchParams;
  const page = pageOf(rest.page);
  const { listings, total } = await api<Found>('GET', `/moderation/listings?${new URLSearchParams({ q, status, page: String(page) })}`);
  const to = (next: string) => `/annonces?${new URLSearchParams({ ...(q && { q }), ...(next && { status: next }) })}`;
  return (
    <Page
      title="Annonces"
      lead={plural(total, 'annonce trouvée', 'annonces trouvées')}
      tools={
        <form action="/annonces" role="search" className="flex w-full gap-2 sm:w-auto">
          {status && <input type="hidden" name="status" value={status} />}
          <Input name="q" type="search" defaultValue={q} placeholder="Numéro, titre, nom, téléphone" aria-label="Chercher une annonce" className="sm:w-80" />
          <button type="submit" className={button('olive')}>
            Chercher
          </button>
        </form>
      }
    >
      <nav aria-label="État" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((one) => (
          <Link
            key={one}
            href={to(one)}
            aria-current={status === one ? 'true' : undefined}
            className={cn('flex h-11 items-center rounded-md border px-3 font-semibold', status === one ? 'bg-olive text-olive-ink border-olive' : 'border-line hover:bg-sunk')}
          >
            {one ? STATUS[one] : 'Toutes'}
          </Link>
        ))}
      </nav>
      {listings.length === 0 ? (
        <Empty title="Aucune annonce">Changez l’état choisi, ou cherchez un autre mot. Un numéro d’annonce se cherche en entier.</Empty>
      ) : (
        <ul className="divide-line border-line bg-surface divide-y overflow-hidden rounded-lg border">
          {listings.map(({ card, owner, reports }) => (
            <li key={card.id} className="hover:bg-ground relative flex items-center gap-4 p-3">
              {card.photo ? <img src={photo(card.photo)} alt="" loading="lazy" className="bg-sunk h-16 w-20 shrink-0 rounded object-cover" /> : <span className="bg-sunk h-16 w-20 shrink-0 rounded" />}
              <div className="min-w-0 flex-1">
                <Link href={`/annonces/${card.id}`} className="font-bold after:absolute after:inset-0">
                  {card.title || 'Sans titre'}
                </Link>
                <p className="text-soft truncate">
                  {DEAL[card.deal]}, {KIND[card.kind].toLowerCase()}, par {owner}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2 sm:hidden">
                  <span className="font-bold">{price(card)}</span>
                  <Tag tone={card.status === 'published' ? 'olive' : card.status === 'pending' ? 'banco' : 'plain'}>{STATUS[card.status]}</Tag>
                </p>
              </div>
              <div className="hidden shrink-0 items-center gap-2 sm:flex">
                {reports > 0 && <Tag tone="stop">{plural(reports, 'signalement')}</Tag>}
                <DemoTag when={card.demo} />
                <Tag tone={card.status === 'published' ? 'olive' : card.status === 'pending' ? 'banco' : 'plain'}>{STATUS[card.status]}</Tag>
              </div>
              <p className="hidden w-40 shrink-0 text-right font-bold md:block">{price(card)}</p>
              <Plate>{card.number}</Plate>
            </li>
          ))}
        </ul>
      )}
      <Pager path="/annonces" search={{ q, status }} page={page} more={(page + 1) * 30 < total} />
    </Page>
  );
}
