import { useEffect } from 'react';
import { create } from 'zustand';

/** Vrai quand la carte tarde trop : le service de cartes ne répond pas. */
export const useMapTrouble = create<{ late: boolean }>(() => ({ late: false }));

const PATIENCE_MS = 10_000;

/** Surveille l'arrivée de la carte. `failed` dit une erreur reçue avant elle. */
export function useMapWatch(ready: boolean, failed = false): void {
  useEffect(() => {
    if (ready) return undefined;
    const timer = setTimeout(() => useMapTrouble.setState({ late: true }), failed ? 0 : PATIENCE_MS);
    return () => {
      clearTimeout(timer);
      useMapTrouble.setState({ late: false });
    };
  }, [ready, failed]);
}
