import { useSyncExternalStore } from 'react';

export interface Store<T> {
  get(): T;
  set(next: T | ((current: T) => T)): void;
  subscribe(listener: () => void): () => void;
  use(): T;
}

/** A value shared by several screens; `key` also keeps it between visits. */
export function createStore<T>(initial: T, key?: string): Store<T> {
  let value = key ? restore(key, initial) : initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const get = () => value;
  return {
    get,
    subscribe,
    set(next) {
      value = typeof next === 'function' ? (next as (current: T) => T)(value) : next;
      if (key) {
        try {
          localStorage.setItem(key, JSON.stringify(value));
        } catch {
          // Private browsing or full storage: the value lives for this visit.
        }
      }
      listeners.forEach((listener) => listener());
    },
    use: () => useSyncExternalStore(subscribe, get),
  };
}

function restore<T>(key: string, initial: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return initial;
    const saved = JSON.parse(raw) as T;
    return Array.isArray(initial) ? saved : { ...initial, ...saved };
  } catch {
    return initial;
  }
}
