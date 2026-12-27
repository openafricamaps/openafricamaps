'use client';

import {
  BookOpenText,
  Car,
  ChartNoAxesColumn,
  IdCard,
  MapPinned,
  ScrollText,
  Tags,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const LINKS: { href: Route; label: string; icon: LucideIcon }[] = [
  { href: '/', label: 'En direct', icon: MapPinned },
  { href: '/courses', label: 'Courses', icon: BookOpenText },
  { href: '/chauffeurs', label: 'Chauffeurs', icon: IdCard },
  { href: '/vehicules', label: 'Véhicules', icon: Car },
  { href: '/comptes', label: 'Comptes', icon: Users },
  { href: '/tarifs', label: 'Tarifs', icon: Tags },
  { href: '/statistiques', label: 'Statistiques', icon: ChartNoAxesColumn },
  { href: '/journal', label: 'Journal', icon: ScrollText },
];

export function Nav({ pending, onGo }: { pending: number; onGo?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Rubriques" className="flex flex-col gap-0.5">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const here = href === '/' ? path === '/' : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onGo}
            aria-current={here ? 'page' : undefined}
            className={cn(
              'flex h-11 items-center gap-3 rounded-md px-3 font-semibold transition-colors',
              here ? 'bg-taxi text-board' : 'text-board-muted hover:bg-board-raised hover:text-board-foreground',
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
            {href === '/chauffeurs' && pending > 0 && (
              <span
                className={cn(
                  'meter ml-auto rounded-sm px-1.5 text-base leading-6',
                  here ? 'bg-board text-taxi' : 'bg-taxi text-board',
                )}
                aria-label={`${pending} à valider`}
              >
                {pending}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
