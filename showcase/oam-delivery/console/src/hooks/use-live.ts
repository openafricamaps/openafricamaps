'use client';

import type { ClientEvents, ServerEvents } from '@contract';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

type Handlers = Partial<ServerEvents> & {
  /** Après une coupure : ce qui s'est passé entre-temps est à relire. */
  onReturn?: () => void;
};

async function token(expired: () => void): Promise<string | null> {
  const response = await fetch('/api/live', { cache: 'no-store' }).catch(() => null);
  if (response?.status === 401) expired();
  return response?.ok ? ((await response.json()) as { token: string }).token : null;
}

/** Le temps réel de l'API. Rend `false` tant que la liaison est coupée. */
export function useLive(url: string, handlers: Handlers): boolean {
  const router = useRouter();
  const [connected, setConnected] = useState(true);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    let closed = false;
    let lost = false;
    let comeback: ReturnType<typeof setTimeout> | undefined;
    const socket: Socket<ServerEvents, ClientEvents> = io(url, {
      transports: ['websocket'],
      auth: (send) =>
        void token(() => router.replace('/connexion?raison=expiree')).then((value) => send({ token: value })),
      reconnectionDelayMax: 8_000,
    });
    const again = (delay: number) => {
      comeback = setTimeout(() => !closed && socket.connect(), delay);
    };
    socket.on('connect', () => {
      setConnected(true);
      if (lost) latest.current.onReturn?.();
      lost = false;
    });
    socket.on('disconnect', (reason) => {
      if (closed) return;
      lost = true;
      setConnected(false);
      // Le serveur ferme quand le jeton expire ; socket.io ne revient alors pas seul.
      if (reason === 'io server disconnect') again(300);
    });
    socket.on('connect_error', () => {
      lost = true;
      setConnected(false);
      if (!socket.active) again(5_000);
    });
    socket.on('order', (order) => latest.current.order?.(order));
    socket.on('position', (message) => latest.current.position?.(message));
    socket.on('fleet', (courier) => latest.current.fleet?.(courier));
    return () => {
      closed = true;
      clearTimeout(comeback);
      socket.disconnect();
    };
  }, [url, router]);

  return connected;
}
