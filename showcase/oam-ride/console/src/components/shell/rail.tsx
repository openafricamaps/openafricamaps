'use client';

import { LogOut, Menu } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { logout } from '@/app/connexion/actions';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Nav } from './nav';
import { ThemeSwitch } from './theme-switch';

/** La planche de bord : en encre de jour comme de nuit. */
export function Rail({ name, pending }: { name: string; pending: number }) {
  const [open, setOpen] = useState(false);
  const inside = (
    <>
      <Brand />
      <Nav pending={pending} onGo={() => setOpen(false)} />
      <div className="mt-auto space-y-3">
        <ThemeSwitch />
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate font-semibold">{name}</p>
          <form action={logout}>
            <button
              type="submit"
              aria-label="Quitter le poste"
              title="Quitter le poste"
              className="text-board-muted hover:bg-board-raised hover:text-board-foreground grid size-9 place-items-center rounded-md"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </form>
        </div>
      </div>
    </>
  );
  return (
    <>
      <aside className="bg-board text-board-foreground sticky top-0 hidden h-dvh w-56 shrink-0 flex-col gap-6 p-4 lg:flex">
        {inside}
      </aside>
      <div className="bg-board text-board-foreground sticky top-0 z-30 flex h-14 items-center justify-between px-4 lg:hidden">
        <Brand />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Ouvrir le menu" className="hover:bg-board-raised size-11 hover:text-inherit">
              <Menu className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="bg-board text-board-foreground border-board-line w-64 gap-6 p-4" aria-describedby={undefined}>
            <SheetTitle className="sr-only">Menu</SheetTitle>
            {inside}
          </SheetContent>
        </Sheet>
      </div>
    </>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="font-display bg-taxi text-board rounded-t-md rounded-b-[2px] px-2 py-1 text-lg leading-none font-bold tracking-wide">
        OAM
      </span>
      <span className="font-display text-2xl leading-none font-bold">Ride</span>
    </Link>
  );
}
