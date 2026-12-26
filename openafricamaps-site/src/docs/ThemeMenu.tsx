'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { Menu, MenuContent, MenuItemIcon, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/keyframery/menu';
import type { DocsTexts } from './texts';
import { followTheme, readTheme, setTheme, type Theme, THEMES } from './theme';

const ICONS: Record<Theme, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

/** Light, dark, or like the device. The button shows the sun or the moon: the CSS picks, so that it is right at once. */
export function ThemeMenu({ t }: { t: DocsTexts['theme'] }) {
  const theme = useSyncExternalStore(followTheme, readTheme, () => 'system' as const);
  return (
    <Menu>
      <MenuTrigger className="theme" aria-label={`${t.label}: ${t[theme]}`} title={t.label}><Sun aria-hidden className="theme-sun" /><Moon aria-hidden className="theme-moon" /></MenuTrigger>
      <MenuContent align="end" className="min-w-40">
        <MenuRadioGroup<Theme> aria-label={t.label} value={theme} onValueChange={(next) => setTheme(next)}>
          {THEMES.map((id) => {
            const Icon = ICONS[id];
            return <MenuRadioItem key={id} value={id} closeOnSelect><MenuItemIcon><Icon /></MenuItemIcon>{t[id]}<MenuItemIndicator /></MenuRadioItem>;
          })}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
