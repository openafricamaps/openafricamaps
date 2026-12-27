'use client';

import { useCallback, useRef, useSyncExternalStore } from 'react';

const KEY = 'oam-delivery-sonnerie';
const listeners = new Set<() => void>();
const listen = (changed: () => void) => {
  listeners.add(changed);
  return () => listeners.delete(changed);
};

/**
 * Deux notes de cuivre à l'arrivée d'une commande. Coupée au départ : un
 * navigateur refuse de sonner avant un geste, et un son se choisit.
 */
export function useChime() {
  const on = useSyncExternalStore(listen, () => localStorage.getItem(KEY) === '1', () => false);
  const context = useRef<AudioContext>(null);

  const ring = useCallback(() => {
    if (localStorage.getItem(KEY) !== '1') return;
    const audio = (context.current ??= new AudioContext());
    void audio.resume();
    [880, 1174.7].forEach((pitch, index) => {
      const start = audio.currentTime + index * 0.18;
      const note = audio.createOscillator();
      const volume = audio.createGain();
      note.type = 'triangle';
      note.frequency.value = pitch;
      volume.gain.setValueAtTime(0.0001, start);
      volume.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      note.connect(volume).connect(audio.destination);
      note.start(start);
      note.stop(start + 1);
    });
  }, []);

  const toggle = useCallback(() => {
    localStorage.setItem(KEY, localStorage.getItem(KEY) === '1' ? '0' : '1');
    listeners.forEach((changed) => changed());
    ring();
  }, [ring]);

  return { on, toggle, ring };
}
