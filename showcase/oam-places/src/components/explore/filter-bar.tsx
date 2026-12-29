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
import { Toggle, toggleVariants } from '@/components/ui/toggle';
import { MORE_SECTIONS, SECTIONS, findSection } from '@/domain/categories';
import { toneOf } from '@/domain/tones';
import { cn } from '@/lib/utils';

const chip = 'shrink-0 cursor-pointer px-3 hover:bg-accent hover:text-accent-foreground';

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
    <section aria-label="Filtres" className="flex h-14 shrink-0 items-center border-b bg-card">
      <label className="flex h-full shrink-0 cursor-pointer items-center gap-2.5 border-r px-4 text-sm font-medium sm:px-6">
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
        <Toggle size="lg" pressed={!section} onPressedChange={() => onSection(undefined)} className={chip}>
          Tout
        </Toggle>
        {SECTIONS.map((s) => (
          <Toggle
            key={s.slug}
            size="lg"
            pressed={section === s.slug}
            onPressedChange={(on) => onSection(on ? s.slug : undefined)}
            data-tone={toneOf(s.categories[0])}
            className={cn(chip, 'data-[state=on]:bg-tone-wash data-[state=on]:text-tone')}
          >
            <CategoryIcon category={s.categories[0]} className="text-tone" />
            {s.name}
          </Toggle>
        ))}
        <Menu onAction={(slug) => onSection(findSection(slug)?.slug)}>
          <MenuTrigger
            className={cn(
              toggleVariants({ size: 'lg' }),
              chip,
              'bg-none shadow-none! dark:bg-none dark:shadow-none!',
              other ? 'bg-accent text-accent-foreground dark:bg-accent' : 'bg-transparent dark:bg-transparent',
            )}
          >
            {other?.name ?? 'Autres rubriques'}
            <ChevronDown aria-hidden />
          </MenuTrigger>
          <MenuContent align="end" className="min-w-60 rounded-md">
            {MORE_SECTIONS.map((s) => (
              <MenuItem key={s.slug} value={s.slug} className="min-h-10 text-sm">
                <MenuItemIcon data-tone={toneOf(s.categories[0])}>
                  <CategoryIcon category={s.categories[0]} className="text-tone" />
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
