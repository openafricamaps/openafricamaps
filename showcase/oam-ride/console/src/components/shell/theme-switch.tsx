'use client';

import { Moon, Sun, SunMoon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';

const THEMES = [
  { value: 'system', label: 'Selon l’appareil', icon: SunMoon },
  { value: 'light', label: 'Jour', icon: Sun },
  { value: 'dark', label: 'Nuit', icon: Moon },
] as const;

const never = () => () => undefined;

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  // Le serveur ne connaît pas le choix gardé par le navigateur.
  const mounted = useSyncExternalStore(never, () => true, () => false);
  return (
    <div role="radiogroup" aria-label="Éclairage" className="border-board-line flex rounded-md border">
      {THEMES.map(({ value, label, icon: Icon }) => {
        const on = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              'grid h-9 flex-1 place-items-center rounded-[5px]',
              on ? 'bg-board-raised text-taxi' : 'text-board-muted hover:text-board-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
