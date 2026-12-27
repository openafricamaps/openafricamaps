import type { FareRule } from '@contract';
import type { Metadata } from 'next';
import { PageHead } from '@/components/page-head';
import { read } from '@/server/api';
import { Fares } from './fares';

export const metadata: Metadata = { title: 'Tarifs' };

export default async function FaresPage() {
  const fares = await read<(FareRule & { updatedAt: string })[]>('/admin/fares');
  // La moto d'abord : c'est la course la plus commandée.
  const ordered = [...fares].sort((a, b) => (a.kind === 'moto' ? -1 : 1) - (b.kind === 'moto' ? -1 : 1));
  return (
    <div className="p-5 lg:p-8">
      <PageHead
        title="Tarifs"
        lead="Un nouveau tarif vaut pour les prochains devis. Les courses déjà commandées gardent leur prix."
      />
      <Fares fares={ordered} />
    </div>
  );
}
