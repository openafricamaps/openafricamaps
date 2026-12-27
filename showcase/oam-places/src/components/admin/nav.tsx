'use client';

import { BookOpen, ChartColumn, Inbox, ScrollText, Store, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Mark } from '@/components/site/mark';
import { cn } from '@/lib/utils';

const ICONS = { statistics: ChartColumn, queue: Inbox, places: Store, people: Users, log: ScrollText };

export interface NavItem {
  href: string;
  name: string;
  icon: keyof typeof ICONS;
  badge?: number;
}

/** Colonne à gauche sur un écran large, bande qui défile sur un téléphone. */
export function AdminNav({ items, person }: { items: readonly NavItem[]; person: { name: string; role: string } }) {
  const pathname = usePathname();
  const strip = useRef<HTMLElement>(null);

  // Sur un téléphone, la page ouverte peut être au bout de la bande.
  useEffect(() => {
    const active = strip.current?.querySelector<HTMLElement>('[aria-current=page]');
    if (strip.current && active) strip.current.scrollLeft = active.offsetLeft - strip.current.offsetLeft - 48;
  }, [pathname]);

  return (
    <aside className="flex bg-cover text-cover-ink max-lg:flex-col lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col">
      <div className="flex h-14 items-center justify-between px-4 lg:h-auto lg:px-5 lg:pt-6 lg:pb-8">
        <Link href="/admin" className="flex items-center gap-2.5 rounded-md">
          <Mark className="size-7" />
          <span className="title text-xl">Rédaction</span>
        </Link>
        <Link href="/" className="flex h-10 items-center gap-2 rounded-md px-2 text-sm font-semibold hover:text-white lg:hidden">
          <BookOpen aria-hidden className="size-4" />
          Voir le guide
        </Link>
      </div>
      <nav ref={strip} aria-label="Administration" className="overflow-x-auto px-2 max-lg:pb-2 lg:flex-1 lg:px-3">
        <ul className="flex gap-1 lg:flex-col">
          {items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = item.href === '/admin' ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-10 items-center gap-3 rounded-md px-3 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors',
                    active ? 'bg-millet text-millet-ink' : 'hover:bg-cover-line/60 hover:text-white',
                  )}
                >
                  <Icon aria-hidden className="size-[1.125rem]" />
                  <span className="flex-1">{item.name}</span>
                  {!!item.badge && (
                    <span className="figures text-sm">
                      {item.badge}
                      <span className="sr-only"> en attente</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="px-5 pb-6 text-sm max-lg:hidden">
        <p className="font-semibold text-white">{person.name}</p>
        <p>{person.role}</p>
        <Link href="/" className="mt-3 inline-flex min-h-9 items-center gap-2 font-semibold hover:text-white">
          <BookOpen aria-hidden className="size-4" />
          Voir le guide
        </Link>
      </div>
    </aside>
  );
}
