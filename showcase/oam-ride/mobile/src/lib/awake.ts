import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

let users = 0;

/**
 * Garde l'écran allumé pendant une course. `useKeepAwake` d'Expo laisse passer
 * une erreur quand le navigateur refuse, par exemple dans un onglet caché : la
 * course n'a pas à s'arrêter pour cela.
 */
export function useAwake(): void {
  useEffect(() => {
    users += 1;
    void activateKeepAwakeAsync('course').catch(() => undefined);
    return () => {
      users -= 1;
      if (users === 0) void deactivateKeepAwake('course').catch(() => undefined);
    };
  }, []);
}
