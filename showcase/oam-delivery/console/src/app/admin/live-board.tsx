'use client';

import type { AdminCourier, Order, OrderStatus, Position } from '@contract';
import { WifiOff } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { At, DeliveryMap, type MapSource } from '@/components/map/delivery-map';
import { CourierMark, DoorMark, ShopMark } from '@/components/map/marks';
import { Empty } from '@/components/page';
import { DemoTag, StatusTag } from '@/components/tags';
import { useLive } from '@/hooks/use-live';
import { useNow } from '@/hooks/use-now';
import { isOver, plural, SEARCH, time, VEHICLE } from '@/lib/format';
import { cn } from '@/lib/utils';

const BAMAKO = { latitude: 12.632, longitude: -7.988 };

/** Ce qui demande un regard d'abord : sans livreur, puis en retard, puis le reste. */
function urgency(order: Order, now: number): number {
  if (order.search === 'none') return 0;
  if (order.status === 'placed' && now - Date.parse(order.createdAt) > 4 * 60_000) return 1;
  if (order.search === 'searching' && order.status === 'ready') return 2;
  return 3;
}

export function LiveBoard({ api, source, first, couriers, now: started }: { api: string; source: MapSource; first: Order[]; couriers: AdminCourier[]; now: number }) {
  const router = useRouter();
  const now = useNow(started, 10);
  const [orders, setOrders] = useState(first);
  const [fleet, setFleet] = useState<Record<string, { online: boolean; position: Position | null }>>(() =>
    Object.fromEntries(couriers.map(({ id, online, position }) => [id, { online, position }])),
  );
  const [chosen, choose] = useState<string | null>(null);

  const connected = useLive(api, {
    order: (order) =>
      setOrders((before) => {
        const others = before.filter(({ id }) => id !== order.id);
        return isOver(order.status) ? others : [...others, order];
      }),
    fleet: ({ id, ...state }) => setFleet((before) => ({ ...before, [id]: state })),
    onReturn: () => router.refresh(),
  });
  // Après `refresh`, la liste du serveur remplace celle d'avant la coupure.
  const [seen, setSeen] = useState(first);
  if (seen !== first) {
    setSeen(first);
    setOrders(first);
  }

  const sorted = useMemo(
    () => [...orders].sort((a, b) => urgency(a, now) - urgency(b, now) || a.createdAt.localeCompare(b.createdAt)),
    [orders, now],
  );
  const order = orders.find(({ id }) => id === chosen) ?? null;
  const online = couriers.flatMap((courier) => {
    const state = fleet[courier.id];
    return state?.online && state.position ? [{ ...courier, position: state.position }] : [];
  });
  const busy = new Set(orders.flatMap(({ courier }) => (courier ? [courier.id] : [])));

  return (
    <div className="grid gap-5 lg:h-[calc(100dvh-8.5rem)] lg:grid-cols-[minmax(340px,430px)_minmax(0,1fr)]">
      <section aria-label="Commandes en cours" className="flex min-h-0 flex-col">
        <header className="mb-3 flex items-baseline justify-between gap-3">
          <h1 className="sign text-2xl">{plural(orders.length, 'commande')} en cours</h1>
          <p className="text-muted-foreground font-semibold">{plural(online.length, 'livreur')}</p>
        </header>
        {!connected && (
          <p role="status" className="text-clay mb-3 flex items-center gap-2 font-semibold">
            <WifiOff className="size-4" aria-hidden />
            Liaison coupée. On réessaie.
          </p>
        )}
        {sorted.length === 0 ? (
          <Empty motif="parcel" title="Rien ne roule">
            Les commandes passées dans l’application apparaissent ici dès leur envoi.
          </Empty>
        ) : (
          <ul className="bg-card min-h-0 flex-1 divide-y overflow-y-auto rounded-xl">
            {sorted.map((one) => (
              <li key={one.id}>
                <button
                  type="button"
                  aria-pressed={one.id === chosen}
                  onClick={() => choose(one.id === chosen ? null : one.id)}
                  className={cn('focus-visible:ring-ring/60 w-full cursor-pointer px-5 py-3.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset', one.id === chosen ? 'bg-accent' : 'hover:bg-muted/60')}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="code text-2xl">{one.code}</span>
                    <StatusTag status={one.status} />
                  </span>
                  <span className="mt-1.5 flex items-center gap-2 font-semibold">
                    <span className="truncate">{one.shop?.name ?? one.contents ?? 'Colis'}</span>
                    {one.demo && <DemoTag />}
                  </span>
                  <span className="text-muted-foreground block truncate">
                    vers {one.dropoff.area}
                    {one.courier && `, avec ${one.courier.name}`}
                    {one.eta && `, vers ${time(one.eta.arriveAt)}`}
                  </span>
                  {!one.courier && one.status !== 'placed' && (
                    <span className={cn('mt-0.5 block font-semibold', one.search === 'none' ? 'text-destructive' : 'text-clay')}>{SEARCH[one.search]}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="relative h-[52dvh] max-lg:order-first lg:h-auto">
        <DeliveryMap
          source={source}
          center={BAMAKO}
          zoom={12.2}
          line={order?.route}
          fit={order?.route}
          padding={{ top: 80, right: 70, bottom: 150, left: 70 }}
          label="Livreurs et commandes en cours"
          className="h-full rounded-xl"
        >
          {online.map((courier) => (
            <At key={courier.id} point={courier.position}>
              <CourierMark vehicle={courier.vehicle.kind} name={courier.name} busy={busy.has(courier.id)} />
            </At>
          ))}
          {order && (
            <>
              <At point={order.pickup} above>
                <ShopMark motif={order.shop?.motif ?? 'parcel'} name={order.shop?.name ?? order.pickup.label} />
              </At>
              <At point={order.dropoff} above>
                <DoorMark />
              </At>
            </>
          )}
        </DeliveryMap>
        {order && <Chosen order={order} />}
      </div>
    </div>
  );
}

const NEXT: Partial<Record<OrderStatus, string>> = {
  placed: 'Le commerce doit répondre.',
  preparing: 'Le commerce prépare.',
};

function Chosen({ order }: { order: Order }) {
  return (
    <aside aria-label={`Commande ${order.code}`} className="bg-card absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border px-6 py-4 sm:right-auto sm:max-w-2xl">
      <p className="code text-4xl">{order.code}</p>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {order.pickup.label} vers {order.dropoff.label}
        </p>
        <p className="text-muted-foreground flex flex-wrap items-center gap-x-2">
          {order.courier ? `${order.courier.name}, ${VEHICLE[order.courier.vehicle].toLowerCase()}` : (NEXT[order.status] ?? SEARCH[order.search])}
          {order.courier?.simulated && <DemoTag simulated />}
        </p>
      </div>
      <Link href={`/admin/commandes/${order.id}` as Route} className="text-accent-foreground font-semibold underline underline-offset-4">
        Ouvrir
      </Link>
    </aside>
  );
}
