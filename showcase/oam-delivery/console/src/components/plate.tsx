'use client';

import type { Me } from '@contract';
import { LogOut, Moon, Sun, UserRound } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { useEffect, useRef, type ReactNode } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { phone, ROLE } from '@/lib/format';
import { cn } from '@/lib/utils';
import { logout } from '@/server/session-actions';
import { DemoTag } from './tags';

export interface PlateLink {
  href: Route;
  label: string;
  /** Un nombre à traiter. */
  count?: number;
}

/** La plaque de la boutique : le nom, les pages, et qui est là. */
export function Plate({ user, home, name, links, children }: { user: Me; home: Route; name: string; links: PlateLink[]; children?: ReactNode }) {
  const path = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const nav = useRef<HTMLElement>(null);
  // Sur un téléphone, la page ouverte peut être hors du bandeau.
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [path]);
  return (
    <div className="p-2 pb-0 sm:p-3 sm:pb-0">
      <header className="liner bg-plate text-plate-foreground flex flex-wrap items-center gap-x-5 rounded-xl px-4 py-2.5 [--liner-inset:5px] [--liner-opacity:.32] sm:px-6 lg:flex-nowrap">
        <Link href={home} className="focus-visible:ring-plate-foreground flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1 lg:flex-none outline-none focus-visible:ring-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={34} height={34} className="shrink-0" />
          <span className="sign truncate text-lg">{name}</span>
        </Link>
        <nav
          ref={nav}
          aria-label="Pages"
          className="order-last -mx-1 flex w-full gap-1 overflow-x-auto px-1 pt-1.5 [scrollbar-width:none] lg:order-none lg:w-auto lg:flex-1 lg:pt-0"
        >
          {links.map(({ href, label, count }) => {
            const here = href === home ? path === href : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={here ? 'page' : undefined}
                className={cn(
                  'focus-visible:ring-plate-foreground inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-[13.5px] font-semibold outline-none focus-visible:ring-2',
                  here ? 'bg-plate-foreground text-plate' : 'hover:bg-plate-deep',
                )}
              >
                {label}
                {!!count && (
                  <span className={cn('rounded-full px-1.5 text-xs leading-5', here ? 'bg-plate text-plate-foreground' : 'bg-plate-foreground text-plate')}>
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {children}
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Mon compte"
              className="hover:bg-plate-deep focus-visible:ring-plate-foreground grid size-10 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2"
            >
              <UserRound className="size-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>
                <span className="flex items-center gap-2">
                  {user.name} {user.demo && <DemoTag />}
                </span>
                <span className="text-muted-foreground block text-xs font-normal">
                  {ROLE[user.role]}, {phone(user.phone)}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
                {resolvedTheme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
                {resolvedTheme === 'dark' ? 'Affichage clair' : 'Affichage sombre'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void logout()}>
                <LogOut aria-hidden />
                Se déconnecter
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </div>
  );
}
