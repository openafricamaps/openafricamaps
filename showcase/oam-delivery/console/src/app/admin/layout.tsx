import type { AdminStats } from '@contract';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Plate } from '@/components/plate';
import { read, requireRole } from '@/server/api';

export const metadata: Metadata = { title: { default: 'Équipe', template: '%s · OAM-Delivery' } };

export default async function TeamLayout({ children }: { children: ReactNode }) {
  const user = await requireRole('admin');
  const { toReview } = await read<AdminStats>('/admin/stats', { days: 7 });
  return (
    <>
      <Plate
        user={user}
        home="/admin"
        name="OAM-Delivery"
        links={[
          { href: '/admin', label: 'En direct' },
          { href: '/admin/commandes', label: 'Commandes' },
          { href: '/admin/commerces', label: 'Commerces', count: toReview.shops },
          { href: '/admin/livreurs', label: 'Livreurs', count: toReview.couriers },
          { href: '/admin/comptes', label: 'Comptes' },
          { href: '/admin/chiffres', label: 'Chiffres' },
          { href: '/admin/tarifs', label: 'Tarifs' },
          { href: '/admin/journal', label: 'Journal' },
        ]}
      />
      <main id="contenu" className="mx-auto w-full max-w-[1600px] px-3 py-5 sm:px-6 sm:py-7">
        {children}
      </main>
    </>
  );
}
