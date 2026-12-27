import type { Tariff } from '@contract';
import type { Metadata } from 'next';
import { PageHead } from '@/components/page';
import { read } from '@/server/api';
import { TariffForm } from './form';

export const metadata: Metadata = { title: 'Tarifs' };

export default async function TariffsPage() {
  const tariffs = await read<Tariff[]>('/admin/tariffs');
  return (
    <>
      <PageHead title="Tarifs" note="Un changement vaut pour les prochains devis. Les commandes déjà passées gardent leur prix. Chaque montant est arrondi à 25 F." />
      <ul className="mt-6 grid gap-5 lg:grid-cols-2">
        {tariffs.map((tariff) => (
          <TariffForm key={tariff.vehicle} tariff={tariff} />
        ))}
      </ul>
    </>
  );
}
