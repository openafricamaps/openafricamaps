import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { button } from '@/components/controls';
import { Plate } from '@/components/plate';
import type { Page as Found } from '@/lib/types';
import { api } from '@/server/api';

export const metadata: Metadata = { title: 'À relire' };

export default async function Page() {
  const { listings } = await api<Found>('GET', '/moderation/listings?status=pending');
  const first = listings[0];
  if (first) redirect(`/relecture/${first.card.id}`);
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-2 px-6 py-24 text-center">
      <Plate big>0</Plate>
      <h1 className="mt-4 text-2xl font-extrabold">Tout est relu</h1>
      <p className="text-soft">La page se met à jour seule quand une annonce arrive.</p>
      <Link href="/signalements" className={button('line', 'mt-3')}>
        Voir les signalements
      </Link>
    </div>
  );
}
