import type { ReactNode } from 'react';
import type { Page } from '@/lib/types';
import { api } from '@/server/api';
import { photo } from '@/server/config';
import { Queue } from './queue';

export default async function Layout({ children }: { children: ReactNode }) {
  const { listings, total } = await api<Page>('GET', '/moderation/listings?status=pending');
  if (total === 0) return <main id="contenu" tabIndex={-1} className="outline-none">{children}</main>;
  return (
    <div className="mx-auto grid max-w-[100rem] grid-cols-[minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Queue
        total={total}
        now={new Date().toISOString()}
        listings={listings.map(({ card, owner, submittedAt }) => ({
          id: card.id,
          number: card.number,
          title: card.title,
          owner,
          submittedAt,
          photo: card.photo ? photo(card.photo) : null,
        }))}
      />
      <main id="contenu" tabIndex={-1} className="min-w-0 px-4 pt-6 outline-none sm:px-6">
        {children}
      </main>
    </div>
  );
}
