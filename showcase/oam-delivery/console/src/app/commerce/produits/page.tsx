import type { OwnShop } from '@contract';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Empty, PageHead } from '@/components/page';
import { read } from '@/server/api';
import { publicSettings } from '@/server/config';
import { ProductCard } from './card';
import { AddProduct } from './editor';

export const metadata: Metadata = { title: 'Produits' };

export default async function ProductsPage() {
  const { shop } = await read<{ shop: OwnShop | null }>('/merchant/shop');
  if (!shop) redirect('/commerce/etablissement');
  const sections = [...new Set(shop.products.map(({ section }) => section))];
  const { api } = publicSettings();
  const gone = shop.products.filter(({ available }) => !available).length;
  return (
    <>
      <PageHead title="Produits" note={gone ? `${gone} en rupture : les clients les voient barrés, sans pouvoir les prendre.` : undefined}>
        <AddProduct sections={sections} motif={shop.motif} />
      </PageHead>
      {shop.products.length === 0 ? (
        <Empty motif={shop.motif} title="Rien sur l’étal">
          Ajoutez votre premier produit : un nom, un prix, un poids. La photo peut attendre.
        </Empty>
      ) : (
        sections.map((section) => (
          <section key={section} aria-label={section} className="mt-8">
            <h2 className="sign mb-3 text-lg">{section}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shop.products
                .filter((product) => product.section === section)
                .map((product) => (
                  <ProductCard key={product.id} product={product} api={api} sections={sections} />
                ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
