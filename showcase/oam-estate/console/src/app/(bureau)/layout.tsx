import type { ReactNode } from 'react';
import { me, summary } from '@/server/api';
import { TopBar } from './top-bar';

export default async function Layout({ children }: { children: ReactNode }) {
  const [person, numbers] = await Promise.all([me(), summary()]);
  return (
    <>
      <a href="#contenu" className="bg-olive text-olive-ink sr-only z-50 rounded-md px-4 py-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Aller au contenu
      </a>
      <TopBar name={person.name} admin={person.role === 'admin'} pending={numbers.pending} reports={numbers.reports} />
      {children}
    </>
  );
}
