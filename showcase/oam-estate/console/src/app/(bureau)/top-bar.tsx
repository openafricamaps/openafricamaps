'use client';

import { LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { signOut } from '@/server/actions';

/** L'enseigne en haut de la table : où l'on est, et ce qui attend. */
export function TopBar({ name, admin, pending, reports }: { name: string; admin: boolean; pending: number; reports: number }) {
  const path = usePathname();
  const router = useRouter();

  // La file se remplit pendant qu'on lit. Un onglet caché ne demande rien.
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && router.refresh(), 60_000);
    return () => clearInterval(timer);
  }, [router]);

  // Sur un téléphone, les onglets défilent : celui de la page reste en vue.
  const current = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // Sans accolades, l'effet rendrait la promesse que Chrome donne ici, et React l'appellerait.
    current.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [path]);

  const pages = [
    { href: '/relecture', text: 'À relire', waiting: pending },
    { href: '/signalements', text: 'Signalements', waiting: reports },
    { href: '/annonces', text: 'Annonces' },
    { href: '/membres', text: 'Membres' },
    { href: '/chiffres', text: 'Chiffres' },
    { href: '/journal', text: 'Journal' },
  ];
  return (
    <header className="bg-plate text-plate-ink p-1.5">
      <div className="border-plate-line/60 flex items-center gap-1 rounded-md border pr-1 pl-4">
        <Link href="/relecture" className="mr-3 hidden font-extrabold whitespace-nowrap focus-visible:outline-current sm:block">
          OAM-Estate
        </Link>
        <nav aria-label="Pages" className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
          <ul className="flex">
            {pages.map(({ href, text, waiting }) => {
              const here = path.startsWith(href);
              return (
                <li key={href} ref={here ? current : undefined}>
                  <Link
                    href={href}
                    aria-current={here ? 'page' : undefined}
                    className={cn(
                      'relative flex h-12 items-center gap-2 px-3 font-semibold whitespace-nowrap focus-visible:-outline-offset-4 focus-visible:outline-current',
                      here ? 'after:bg-plate-ink after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5' : 'opacity-85 hover:opacity-100',
                    )}
                  >
                    {text}
                    {waiting ? <span className="bg-plate-ink text-plate rounded px-1.5 text-[0.8125rem] font-bold">{waiting}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Account name={name} admin={admin} />
      </div>
    </header>
  );
}

function Account({ name, admin }: { name: string; admin: boolean }) {
  const { theme, setTheme } = useTheme();
  const row = 'flex h-11 items-center gap-3 rounded px-3 outline-none data-[highlighted]:bg-sunk data-[state=checked]:font-bold';
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="h-11 shrink-0 rounded px-3 font-semibold hover:bg-black/15 focus-visible:-outline-offset-4 focus-visible:outline-current">
        <span className="hidden md:inline">{name}</span>
        <span className="md:hidden">Compte</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="border-line bg-surface text-ink z-50 min-w-60 rounded-lg border p-1.5">
          <DropdownMenu.Label className="text-soft px-3 py-2">
            {name}, {admin ? 'administration' : 'relecture'}
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={theme} onValueChange={setTheme} aria-label="Apparence">
            <DropdownMenu.RadioItem value="light" className={row}>
              <Sun className="size-5" aria-hidden /> Clair
            </DropdownMenu.RadioItem>
            <DropdownMenu.RadioItem value="dark" className={row}>
              <Moon className="size-5" aria-hidden /> Sombre
            </DropdownMenu.RadioItem>
            <DropdownMenu.RadioItem value="system" className={row}>
              <Monitor className="size-5" aria-hidden /> Comme l’appareil
            </DropdownMenu.RadioItem>
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="bg-line my-1.5 h-px" />
          <DropdownMenu.Item className={row} onSelect={() => void signOut()}>
            <LogOut className="size-5" aria-hidden /> Se déconnecter
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
