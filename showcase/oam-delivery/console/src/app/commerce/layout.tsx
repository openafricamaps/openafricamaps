import type { OwnShop } from '@contract';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Plate } from '@/components/plate';
import { read, requireRole } from '@/server/api';
import { OpenSwitch } from './open-switch';

export const metadata: Metadata = { title: 'Mon commerce' };

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const user = await requireRole('merchant');
  const { shop } = await read<{ shop: OwnShop | null }>('/merchant/shop');
  return (
    <>
      <Plate
        user={user}
        home="/commerce"
        name={shop?.name ?? 'Mon commerce'}
        links={
          shop
            ? [
                { href: '/commerce', label: 'Comptoir' },
                { href: '/commerce/produits', label: 'Produits' },
                { href: '/commerce/commandes', label: 'Historique' },
                { href: '/commerce/ventes', label: 'Ventes' },
                { href: '/commerce/etablissement', label: 'Établissement' },
              ]
            : [{ href: '/commerce/etablissement', label: 'Établissement' }]
        }
      >
        {shop?.review === 'approved' && <OpenSwitch open={shop.open} paused={shop.paused} opensAt={shop.opensAt} closesAt={shop.closesAt} />}
      </Plate>
      <main id="contenu" className="mx-auto w-full max-w-[1600px] px-3 py-5 sm:px-6 sm:py-7">
        {shop?.review === 'pending' && (
          <p role="status" className="bg-clay-soft text-clay mb-6 rounded-lg px-4 py-3 font-semibold">
            L’équipe vérifie votre commerce. En attendant, préparez vos produits : les clients ne le voient pas encore.
          </p>
        )}
        {shop?.review === 'refused' && (
          <p role="alert" className="bg-destructive-soft text-destructive mb-6 rounded-lg px-4 py-3 font-semibold">
            Votre commerce n’a pas été validé : {shop.reviewNote} Corrigez puis enregistrez : la demande repart.
          </p>
        )}
        {children}
      </main>
    </>
  );
}
