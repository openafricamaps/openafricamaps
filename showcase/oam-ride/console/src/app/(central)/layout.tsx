import type { Me, Overview } from '@contract';
import type { ReactNode } from 'react';
import { Rail } from '@/components/shell/rail';
import { api } from '@/server/api';

export default async function CentralLayout({ children }: { children: ReactNode }) {
  const [me, overview] = await Promise.all([api<Me>('GET', '/me'), api<Overview>('GET', '/admin/overview')]);
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a href="#contenu" className="bg-taxi text-board sr-only z-50 rounded-md p-3 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Aller au contenu
      </a>
      <Rail name={me.name} pending={overview.now.pendingDrivers} />
      <main id="contenu" className="flex min-w-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
