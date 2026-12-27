import type { AdminCourier, Review } from '@contract';
import type { Metadata, Route } from 'next';
import { Empty, Enamel, FilterLinks, PageHead, Table } from '@/components/page';
import { Decision } from '@/components/review-decision';
import { DemoTag, ReviewTag } from '@/components/tags';
import { phone, plural, VEHICLE } from '@/lib/format';
import { among, type Search } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Livreurs' };
const REVIEWS = ['pending', 'approved', 'refused'] as const;

export default async function CouriersPage({ searchParams }: { searchParams: Search }) {
  const all = await read<AdminCourier[]>('/admin/couriers');
  const review = among<Review>((await searchParams).avis, REVIEWS);
  // Ceux qui attendent une réponse d'abord.
  const rows = review
    ? all.filter((courier) => courier.review === review)
    : [...all].sort((a, b) => Number(b.review === 'pending') - Number(a.review === 'pending'));
  const total = (wanted: Review) => all.filter((courier) => courier.review === wanted).length;
  return (
    <>
      <PageHead title="Livreurs">
        <FilterLinks
          label="Avis"
          current={review}
          hrefOf={(value) => `/admin/livreurs${value ? `?avis=${value}` : ''}` as Route}
          options={[
            { value: undefined, label: 'Tous', count: all.length },
            { value: 'pending', label: 'À valider', count: total('pending') },
            { value: 'approved', label: 'Validés', count: total('approved') },
            { value: 'refused', label: 'Refusés', count: total('refused') },
          ]}
        />
      </PageHead>
      <Enamel className="mt-6">
        {rows.length === 0 ? (
          <Empty motif="tools" title="Aucun livreur ici">
            Un livreur s’inscrit dans l’application, puis attend votre accord pour rouler.
          </Empty>
        ) : (
          <Table label="Livreurs" head={['Livreur', 'Véhicule et pièce', 'Avis', { text: 'Décision', right: true }]}>
            {rows.map((courier) => (
              <tr key={courier.id}>
                <td>
                  <span className="flex items-center gap-2 font-semibold">
                    <span className={`size-2.5 rounded-full ${courier.online ? 'bg-leaf' : 'border-input border-2'}`} role="img" aria-label={courier.online ? 'En service' : 'Hors service'} />
                    {courier.name} {courier.demo && <DemoTag />}
                  </span>
                  <span className="text-muted-foreground block">
                    {phone(courier.phone)}, {plural(courier.deliveries, 'livraison')}
                  </span>
                </td>
                <td>
                  {VEHICLE[courier.vehicle.kind]} {courier.vehicle.model}, {courier.vehicle.plate}
                  <span className="text-muted-foreground block">Pièce {courier.licence}</span>
                </td>
                <td>
                  <ReviewTag review={courier.review} />
                  {courier.reviewNote && <span className="text-muted-foreground mt-1 block max-w-60 text-[13px]">{courier.reviewNote}</span>}
                </td>
                <td>
                  <Decision kind="couriers" id={courier.id} name={courier.name} current={courier.review} />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Enamel>
    </>
  );
}
