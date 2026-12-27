'use client';

import { WifiOff } from 'lucide-react';
import { useSyncExternalStore } from 'react';

const subscribe = (notify: () => void) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};

export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

/** Prévient que le réseau est coupé, sans cacher ce qui est déjà chargé. */
export function Connection() {
  const online = useOnline();
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center">
      {!online && (
        <p className="flex items-center gap-2 rounded-b-md bg-millet px-4 py-2 text-sm font-semibold text-millet-ink">
          <WifiOff aria-hidden className="size-4" />
          Hors connexion. Ce qui est déjà affiché reste lisible.
        </p>
      )}
    </div>
  );
}
