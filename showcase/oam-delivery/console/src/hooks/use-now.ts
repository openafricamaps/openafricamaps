'use client';

import { useEffect, useState } from 'react';

/** L'heure, rafraîchie de temps en temps. La première vient du serveur : le HTML est le même des deux côtés. */
export function useNow(first: number, everySeconds: number): number {
  const [now, setNow] = useState(first);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everySeconds * 1000);
    return () => clearInterval(timer);
  }, [everySeconds]);
  return now;
}
