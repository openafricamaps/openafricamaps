import { useSyncExternalStore } from 'react';

const KEY = 'oam.admin';
const listeners = new Set<() => void>();
let code = read();

function read(): string {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export const adminCode = () => code;

/** The administration code: forgotten when the tab closes, never written on disk. */
export function setAdminCode(next: string): void {
  code = next;
  try {
    if (next) sessionStorage.setItem(KEY, next);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage refused: the code lives until the page is reloaded.
  }
  listeners.forEach((listener) => listener());
}

export const useAdminCode = (): string =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, adminCode);
