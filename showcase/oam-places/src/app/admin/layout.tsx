import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminNav, type NavItem } from '@/components/admin/nav';
import { ROLE_NAMES, can } from '@/domain/roles';
import { pendingCount } from '@/server/contributions';
import { requirePage } from '@/server/session';

export const metadata: Metadata = {
  title: { default: 'Rédaction', template: '%s · Rédaction' },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const person = await requirePage('moderate', '/admin');
  const pending = await pendingCount();
  const items: NavItem[] = [
    { href: '/admin', name: 'Vue d’ensemble', icon: 'statistics' },
    { href: '/admin/moderation', name: 'Modération', icon: 'queue', badge: pending },
    { href: '/admin/lieux', name: 'Lieux', icon: 'places' },
    ...(can(person.role, 'manageUsers')
      ? [{ href: '/admin/utilisateurs', name: 'Personnes', icon: 'people' } as const]
      : []),
    ...(can(person.role, 'readAuditLog') ? [{ href: '/admin/journal', name: 'Journal', icon: 'log' } as const] : []),
  ];
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <AdminNav items={items} person={{ name: person.name, role: ROLE_NAMES[person.role] }} />
      <main id="contenu" className="min-w-0 flex-1 px-4 py-7 text-[0.9375rem] sm:px-8 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
