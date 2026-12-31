import { useCallback, useEffect, useState, type DependencyList } from 'react';
import { errorText } from './http';

export interface AsyncState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** Runs `load` whenever `deps` change; the last answer stays on screen meanwhile. */
export function useAsync<T>(load: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [state, setState] = useState<Omit<AsyncState<T>, 'reload'>>({ data: null, error: null, loading: true });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let stale = false;
    setState((previous) => ({ data: previous.data, error: null, loading: true }));
    load().then(
      (data) => !stale && setState({ data, error: null, loading: false }),
      (error: unknown) =>
        !stale && setState((previous) => ({ data: previous.data, error: errorText(error), loading: false })),
    );
    return () => {
      stale = true;
    };
  }, [...deps, round]);
  return { ...state, reload: useCallback(() => setRound((n) => n + 1), []) };
}

/** Calls `run` again and again while `on`, but not while the tab is hidden. */
export function useEvery(ms: number, on: boolean, run: () => void): void {
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => document.hidden || run(), ms);
    return () => clearInterval(timer);
  }, [ms, on, run]);
}

export function useDebounced<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
