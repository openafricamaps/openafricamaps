'use client';

import type { Order } from '@contract';
import { Bell, BellOff, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Empty } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useChime } from '@/hooks/use-chime';
import { useLive } from '@/hooks/use-live';
import { useNow } from '@/hooks/use-now';
import { isOver } from '@/lib/format';
import { cn } from '@/lib/utils';
import { liveOrders } from '@/server/actions';
import { Leaving, Ticket } from './ticket';

const byAge = (a: Order, b: Order) => a.createdAt.localeCompare(b.createdAt);

/** Le tableau du comptoir. Il se lit debout, à deux mètres, les mains prises. */
export function Counter({ api, first, now: started, prepMinutes, hasProducts }: { api: string; first: Order[]; now: number; prepMinutes: number; hasProducts: boolean }) {
  const [orders, setOrders] = useState(first);
  const now = useNow(started, 5);
  const chime = useChime();
  const known = useRef(new Set(first.map(({ id }) => id)));

  const receive = useCallback((order: Order) => {
    setOrders((before) => {
      const others = before.filter(({ id }) => id !== order.id);
      return isOver(order.status) ? others : [...others, order].sort(byAge);
    });
  }, []);
  const reload = useCallback(async () => {
    const outcome = await liveOrders().catch(() => null);
    if (outcome?.ok) setOrders(outcome.value);
  }, []);

  const connected = useLive(api, {
    order: (order) => {
      if (!known.current.has(order.id)) {
        known.current.add(order.id);
        if (order.status === 'placed') chime.ring();
      }
      if (order.status === 'cancelled') toast(`Commande ${order.code} annulée.`, { duration: 6000 });
      if (order.status === 'delivered') toast.success(`Commande ${order.code} remise au client.`);
      receive(order);
    },
    onReturn: () => void reload(),
  });

  const lanes = useMemo(
    () => ({
      placed: orders.filter(({ status }) => status === 'placed'),
      preparing: orders.filter(({ status }) => status === 'preparing'),
      ready: orders.filter(({ status }) => status === 'ready'),
      gone: orders.filter(({ status }) => status === 'on_the_way'),
    }),
    [orders],
  );

  const waiting = lanes.placed.length;
  useEffect(() => {
    document.title = `${waiting ? `(${waiting}) ` : ''}Comptoir · OAM-Delivery`;
  }, [waiting]);

  const laneProps = { now, prepMinutes, onChange: receive };
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="sr-only">Comptoir</h1>
        <p role="status" className={cn('flex items-center gap-2 font-semibold', connected ? 'text-muted-foreground' : 'text-clay')}>
          {connected ? (
            waiting ? null : 'Tout est à jour.'
          ) : (
            <>
              <WifiOff className="size-4" aria-hidden />
              Liaison coupée. Les nouvelles commandes arriveront au retour du réseau.
            </>
          )}
        </p>
        <Button variant="outline" size="sm" onClick={chime.toggle} aria-pressed={chime.on}>
          {chime.on ? <Bell aria-hidden /> : <BellOff aria-hidden />}
          {chime.on ? 'Sonnerie allumée' : 'Sonnerie coupée'}
        </Button>
      </div>

      {orders.length === 0 ? (
        <Empty
          motif="rice"
          title={hasProducts ? 'Aucune commande pour l’instant' : 'Votre étal est vide'}
          action={
            hasProducts ? null : (
              <Button asChild size="lg">
                <Link href="/commerce/produits">Ajouter un produit</Link>
              </Button>
            )
          }
        >
          {hasProducts
            ? 'Elles apparaissent ici toutes seules. Laissez cet écran ouvert.'
            : 'Les clients ne peuvent commander que ce que vous leur montrez.'}
        </Empty>
      ) : (
        <div className="grid items-start gap-x-5 gap-y-8 lg:grid-cols-3">
          <Lane title="À accepter" orders={lanes.placed} nothing="Rien à accepter" {...laneProps} />
          <Lane title="En cuisine" orders={lanes.preparing} nothing="Rien sur le feu" {...laneProps} />
          <Lane title="Prêtes" orders={lanes.ready} nothing="Rien à donner" {...laneProps} />
        </div>
      )}
      {lanes.gone.length > 0 && (
        <section aria-label="Parties" className="mt-9">
          <h2 className="sign mb-3 text-xl">
            En route <span className="text-muted-foreground">{lanes.gone.length}</span>
          </h2>
          <ul className="bg-card divide-y rounded-xl">
            {lanes.gone.map((order) => (
              <Leaving key={order.id} order={order} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Lane({ title, orders, nothing, ...rest }: { title: string; orders: Order[]; nothing: string; now: number; prepMinutes: number; onChange: (order: Order) => void }) {
  return (
    <section aria-label={title}>
      <h2 className="sign mb-3 flex items-baseline gap-2.5 text-2xl">
        {title}
        <span className="text-muted-foreground">{orders.length}</span>
      </h2>
      {orders.length === 0 ? (
        <p className="border-input text-muted-foreground rounded-xl border border-dashed px-5 py-8 text-center text-base">{nothing}</p>
      ) : (
        <ul className="grid gap-4">
          {orders.map((order) => (
            <Ticket key={order.id} order={order} {...rest} />
          ))}
        </ul>
      )}
    </section>
  );
}
