'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIcon,
  MenuTrigger,
} from '@/components/keyframery/menu';
import { Switch } from '@/components/keyframery/switch';
import { CategoryIcon } from '@/components/ui/icons';
import { MORE_SECTIONS, SECTIONS, findSection } from '@/domain/categories';
import { cn } from '@/lib/utils';

const chip = (on: boolean) =>
  cn(
    'inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-md px-3 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors [&_svg]:size-[1.125rem]',
    on ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
  );

export function FilterBar({
  section,
  open,
  onSection,
  onOpen,
}: {
  section?: string;
  open: boolean;
  onSection: (slug: string | undefined) => void;
  onOpen: (open: boolean) => void;
}) {
  const other = MORE_SECTIONS.find((s) => s.slug === section);
  const chips = useRef<HTMLDivElement>(null);

  // Sur un petit écran, la rubrique choisie peut être hors de vue.
  useEffect(() => {
    const active = chips.current?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (chips.current && active) chips.current.scrollLeft = active.offsetLeft - chips.current.offsetLeft - 12;
  }, [section]);

  return (
    <section aria-label="Filtres" className="flex h-14 shrink-0 items-center border-b">
      <label className="flex h-full shrink-0 cursor-pointer items-center gap-2.5 border-r px-4 text-[0.9375rem] font-semibold sm:px-6">
        <Switch checked={open} onCheckedChange={onOpen} />
        <span>
          Ouvert<span className="max-sm:sr-only"> maintenant</span>
        </span>
      </label>
      <div
        ref={chips}
        role="group"
        aria-label="Rubrique"
        className="flex h-full min-w-0 flex-1 items-center gap-1 overflow-x-auto px-3 [scrollbar-width:none]"
      >
        <button type="button" aria-pressed={!section} onClick={() => onSection(undefined)} className={chip(!section)}>
          Tout
        </button>
        {SECTIONS.map((s) => (
          <button
            key={s.slug}
            type="button"
            aria-pressed={section === s.slug}
            onClick={() => onSection(section === s.slug ? undefined : s.slug)}
            className={chip(section === s.slug)}
          >
            <CategoryIcon category={s.categories[0]} />
            {s.name}
          </button>
        ))}
        <Menu onAction={(slug) => onSection(findSection(slug)?.slug)}>
          <MenuTrigger
            className={cn(
              chip(!!other),
              'bg-none shadow-none! dark:bg-none dark:shadow-none!',
              !other && 'bg-transparent dark:bg-transparent',
            )}
          >
            {other?.name ?? 'Autres rubriques'}
            <ChevronDown aria-hidden />
          </MenuTrigger>
          <MenuContent align="end" className="min-w-60 rounded-md">
            {MORE_SECTIONS.map((s) => (
              <MenuItem key={s.slug} value={s.slug} className="min-h-10 text-[0.9375rem]">
                <MenuItemIcon>
                  <CategoryIcon category={s.categories[0]} />
                </MenuItemIcon>
                {s.name}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
      </div>
    </section>
  );
}
