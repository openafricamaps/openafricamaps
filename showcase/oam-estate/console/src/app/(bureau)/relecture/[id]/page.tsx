import type { Metadata } from 'next';
import { CaseView } from '@/components/case-view';
import type { Case, Page as Found } from '@/lib/types';
import { api, find } from '@/server/api';

export const metadata: Metadata = { title: 'À relire' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [found, { listings }] = await Promise.all([
    find<Case>(`/moderation/listings/${encodeURIComponent(id)}`),
    api<Found>('GET', '/moderation/listings?status=pending'),
  ]);
  // Le dossier suivant ; au bout de la file, celui du début.
  const at = listings.findIndex(({ card }) => card.id === id);
  const next = listings[at + 1] ?? listings.find(({ card }) => card.id !== id);
  return <CaseView key={id} found={found} now={new Date()} after={next ? `/relecture/${next.card.id}` : '/relecture'} />;
}
