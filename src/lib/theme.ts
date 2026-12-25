import { useEffect, useSyncExternalStore } from 'react';
import { settings } from './oam';

const system = window.matchMedia('(prefers-color-scheme: dark)');

export function useDark(): boolean {
  const { theme } = settings.use();
  const systemDark = useSyncExternalStore(
    (listener) => {
      system.addEventListener('change', listener);
      return () => system.removeEventListener('change', listener);
    },
    () => system.matches,
  );
  return theme === 'auto' ? systemDark : theme === 'dark';
}

export function useThemeOnPage(dark: boolean): void {
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#16110F' : '#FBF5F4');
  }, [dark]);
}
