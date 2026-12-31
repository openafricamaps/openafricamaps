import { useSyncExternalStore } from 'react';

export type Theme = 'system' | 'light' | 'dark';

const KEY = 'oam.admin.theme';
const system = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();
let theme: Theme = read();

function read(): Theme {
  try {
    const kept = localStorage.getItem(KEY);
    return kept === 'light' || kept === 'dark' ? kept : 'system';
  } catch {
    return 'system';
  }
}

const isDark = () => theme === 'dark' || (theme === 'system' && system.matches);

export function applyTheme(): void {
  document.documentElement.classList.toggle('dark', isDark());
}

export function setTheme(next: Theme): void {
  theme = next;
  try {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // Storage refused: the choice lasts until the page is reloaded.
  }
  applyTheme();
  listeners.forEach((listener) => listener());
}

system.addEventListener('change', () => {
  applyTheme();
  listeners.forEach((listener) => listener());
});

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useTheme = (): Theme => useSyncExternalStore(listen, () => theme);
export const useDark = (): boolean => useSyncExternalStore(listen, isDark);
