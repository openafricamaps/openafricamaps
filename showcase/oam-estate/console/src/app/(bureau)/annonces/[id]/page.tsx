import type { Metadata } from 'next';
import { CaseView } from '@/components/case-view';
import type { Case } from '@/lib/types';
import { find } from '@/server/api';

export const metadata: Metadata = { title: 'Annonce' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await find<Case>(`/moderation/listings/${encodeURIComponent(id)}`);
  return (
    <main id="contenu" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-8 outline-none sm:px-6">
      <CaseView found={found} now={new Date()} />
    </main>
  );
}
