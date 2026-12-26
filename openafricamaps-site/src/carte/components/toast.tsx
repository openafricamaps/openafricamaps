import { useEffect } from 'react';
import { createStore } from '../lib/store';

const message = createStore<{ text: string; at: number } | null>(null);

export const create = (text: string) => message.set({ text, at: Date.now() });

export function Toast() {
  const current = message.use();
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => message.set(null), 3500);
    return () => clearTimeout(timer);
  }, [current]);
  return (
    <div className="toast-area" role="status" aria-live="polite">
      {current && <div className="toast">{current.text}</div>}
    </div>
  );
}
