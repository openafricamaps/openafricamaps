import type { AdminShop, Review } from '@contract';
import type { Metadata, Route } from 'next';
import { MotifBasin } from '@/components/basin';
import { Empty, Enamel, FilterLinks, PageHead, Table } from '@/components/page';
import { Decision } from '@/components/review-decision';
import { DemoTag, ReviewTag } from '@/components/tags';
import { phone, plural, SHOP_KIND } from '@/lib/format';
import { among, type Search } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Commerces' };
const REVIEWS = ['pending', 'approved', 'refused'] as const;

export default async function ShopsPage({ searchParams }: { searchParams: Search }) {
  const all = await read<AdminShop[]>('/admin/shops');
  const review = among<Review>((await searchParams).avis, REVIEWS);
  // Ceux qui attendent une réponse d'abord.
  const rows = review
    ? all.filter((shop) => shop.review === review)
    : [...all].sort((a, b) => Number(b.review === 'pending') - Number(a.review === 'pending'));
  const total = (wanted: Review) => all.filter((shop) => shop.review === wanted).length;
  return (
    <>
      <PageHead title="Commerces">
        <FilterLinks
          label="Avis"
          current={review}
          hrefOf={(value) => `/admin/commerces${value ? `?avis=${value}` : ''}` as Route}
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
          <Empty motif="sack" title="Aucun commerce ici">
            Les demandes des commerçants arrivent dans «&nbsp;À valider&nbsp;».
          </Empty>
        ) : (
          <Table label="Commerces" head={['Commerce', 'Gérant', 'Avis', { text: 'Décision', right: true }]}>
            {rows.map((shop) => (
              <tr key={shop.id}>
                <td>
                  <span className="flex items-center gap-4">
                    <MotifBasin motif={shop.motif} size={48} />
                    <span>
                      <span className="flex items-center gap-2 font-semibold">
                        {shop.name} {shop.demo && <DemoTag />}
                      </span>
                      <span className="text-muted-foreground block">
                        {SHOP_KIND[shop.kind]} à {shop.place.area}, {plural(shop.products, 'produit')}, livre à {shop.zoneMinutes} min
                      </span>
                    </span>
                  </span>
                </td>
                <td>
                  {shop.owner.name}
                  <span className="text-muted-foreground block">{phone(shop.owner.phone)}</span>
                </td>
                <td>
                  <ReviewTag review={shop.review} />
                  {shop.reviewNote && <span className="text-muted-foreground mt-1 block max-w-60 text-[13px]">{shop.reviewNote}</span>}
                </td>
                <td>
                  <Decision kind="shops" id={shop.id} name={shop.name} current={shop.review} />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Enamel>
    </>
  );
}
