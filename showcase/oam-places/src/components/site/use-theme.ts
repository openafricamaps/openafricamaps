'use client';

import { useSyncExternalStore } from 'react';
import { THEME_COOKIE, isTheme, type Theme } from '@/lib/theme';

const query = '(prefers-color-scheme: dark)';

function subscribe(notify: () => void) {
  const media = window.matchMedia(query);
  const observer = new MutationObserver(notify);
  media.addEventListener('change', notify);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => {
    media.removeEventListener('change', notify);
    observer.disconnect();
  };
}

const choice = (): Theme | 'system' => {
  const value = document.documentElement.dataset.theme;
  return isTheme(value) ? value : 'system';
};

/** Le thème choisi : clair, sombre, ou celui du système. */
export const useThemeChoice = () => useSyncExternalStore(subscribe, choice, () => 'system' as const);

/** Le thème réellement affiché. */
export const useTheme = (): Theme =>
  useSyncExternalStore(
    subscribe,
    () => {
      const chosen = choice();
      return chosen === 'system' ? (window.matchMedia(query).matches ? 'dark' : 'light') : chosen;
    },
    () => 'light',
  );

export function setTheme(theme: Theme | 'system') {
  const root = document.documentElement;
  if (theme === 'system') {
    delete root.dataset.theme;
    document.cookie = `${THEME_COOKIE}=; path=/; max-age=0; samesite=lax`;
  } else {
    root.dataset.theme = theme;
    document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  }
}
