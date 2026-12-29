'use client';

import { BookOpen, ChartColumn, Inbox, ScrollText, Store, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Mark } from '@/components/site/mark';
import { Hem } from '@/components/site/weave';
import { Badge } from '@/components/ui/badge';
import { buttonStyles } from '@/components/ui/button-styles';
import { PersonAvatar } from '@/components/ui/person-avatar';
import { cn } from '@/lib/utils';

const ICONS = {
  statistics: { icon: ChartColumn, tone: 'fleuve' },
  queue: { icon: Inbox, tone: 'terre' },
  places: { icon: Store, tone: 'feuille' },
  people: { icon: Users, tone: 'nuit' },
  log: { icon: ScrollText, tone: 'lagune' },
} as const;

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
    <aside className="flex border-r bg-card max-lg:flex-col max-lg:border-r-0 max-lg:border-b lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col">
      <div className="flex h-14 items-center justify-between px-4 lg:h-auto lg:px-5 lg:py-5">
        <Link href="/admin" className="flex items-center gap-2.5 rounded-md">
          <Mark />
          <span className="title">Rédaction</span>
        </Link>
        <Link href="/" className={buttonStyles({ look: 'quiet', size: 'sm' }, 'lg:hidden')}>
          <BookOpen aria-hidden />
          Voir le guide
        </Link>
      </div>
      <Hem className="mb-5 h-2.5 max-lg:hidden" />
      <nav ref={strip} aria-label="Administration" className="overflow-x-auto px-2 max-lg:pb-2 lg:flex-1 lg:px-3">
        <ul className="flex gap-1 lg:flex-col">
          {items.map((item) => {
            const { icon: Icon, tone } = ICONS[item.icon];
            const active = item.href === '/admin' ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  data-tone={tone}
                  className={cn(
                    buttonStyles({ look: 'quiet' }),
                    'h-10 w-full justify-start gap-3 px-3',
                    active && 'bg-tone-wash text-tone hover:bg-tone-wash',
                  )}
                >
                  <Icon aria-hidden className="text-tone" />
                  <span className="flex-1 text-left">{item.name}</span>
                  {!!item.badge && (
                    <Badge className="figures bg-tone text-tone-ink">
                      {item.badge}
                      <span className="sr-only"> en attente</span>
                    </Badge>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="px-5 pb-6 text-sm max-lg:hidden">
        <div className="flex items-center gap-3">
          <PersonAvatar name={person.name} />
          <div className="min-w-0">
            <p className="truncate font-medium">{person.name}</p>
            <p className="text-muted-foreground">{person.role}</p>
          </div>
        </div>
        <Link href="/" className={buttonStyles({ look: 'outline', size: 'sm' }, 'mt-4 w-full')}>
          <BookOpen aria-hidden />
          Voir le guide
        </Link>
      </div>
    </aside>
  );
}
