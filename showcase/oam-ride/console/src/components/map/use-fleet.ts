'use client';

import type { ClientEvents, FleetDriver, ServerEvents } from '@contract';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

/** Le jeton du moment. La route le renouvelle s'il a expiré. */
async function token(expired: () => void): Promise<string | null> {
  const response = await fetch('/api/live', { cache: 'no-store' }).catch(() => null);
  if (response?.status === 401) expired();
  return response?.ok ? ((await response.json()) as { token: string }).token : null;
}

/** Les chauffeurs allumés, envoyés par l'API toutes les deux secondes. */
export function useFleet(url: string, first: FleetDriver[]): { fleet: FleetDriver[]; connected: boolean } {
  const router = useRouter();
  const [fleet, setFleet] = useState(first);
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    let closed = false;
    let comeback: ReturnType<typeof setTimeout> | undefined;
    const socket: Socket<ServerEvents, ClientEvents> = io(url, {
      transports: ['websocket'],
      auth: (send) => void token(() => router.replace('/connexion?raison=expiree')).then((value) => send({ token: value })),
      reconnectionDelayMax: 8_000,
    });
    const again = (delay: number) => {
      comeback = setTimeout(() => !closed && socket.connect(), delay);
    };
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', (reason) => {
      setConnected(false);
      // Le serveur ferme quand le jeton expire ; socket.io ne revient alors pas seul.
      if (reason === 'io server disconnect') again(300);
    });
    socket.on('connect_error', () => {
      setConnected(false);
      if (!socket.active) again(5_000);
    });
    socket.on('fleet', setFleet);
    return () => {
      closed = true;
      clearTimeout(comeback);
      socket.disconnect();
    };
  }, [url, router]);

  return { fleet, connected };
}
