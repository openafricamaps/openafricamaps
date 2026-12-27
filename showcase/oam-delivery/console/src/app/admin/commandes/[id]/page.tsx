import type { Order } from '@contract';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DemoTag, StatusTag } from '@/components/tags';
import { dayAndTime, distance, duration, EVENT, francs, isOver, ORDER_KIND, phone, SEARCH, SIZE, time, VEHICLE, weight } from '@/lib/format';
import { read } from '@/server/api';
import { publicSettings } from '@/server/config';
import { EndOrder } from './end';
import { Track } from './track';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await read<Order>(`/admin/orders/${encodeURIComponent((await params).id)}`);
  return { title: `Commande ${code}` };
}

export default async function OrderPage({ params }: Props) {
  const order = await read<Order>(`/admin/orders/${encodeURIComponent((await params).id)}`);
  return (
    <>
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <h1 className="code text-5xl">{order.code}</h1>
        <StatusTag status={order.status} />
        {order.demo && <DemoTag />}
        <p className="text-muted-foreground">
          {ORDER_KIND[order.kind]}, {dayAndTime(order.createdAt)}
        </p>
        {!isOver(order.status) && (
          <div className="ml-auto">
            <EndOrder order={order.id} code={order.code} onTheWay={order.status === 'on_the_way'} />
          </div>
        )}
      </header>
      {order.reason && <p className="bg-destructive-soft text-destructive mt-5 rounded-lg px-4 py-3 font-semibold">{order.reason}</p>}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid gap-6">
          <Track order={order} source={publicSettings().oam} />
          <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
            <Facts title="Départ">
              <strong className="block font-semibold">{order.pickup.label}</strong>
              {order.pickup.landmark}
              {order.pickupNote && <em className="mt-1 block not-italic">«&nbsp;{order.pickupNote}&nbsp;»</em>}
              {order.shop?.phone && <span className="block">{phone(order.shop.phone)}</span>}
            </Facts>
            <Facts title="Arrivée">
              <strong className="block font-semibold">{order.dropoff.label}</strong>
              {order.dropoff.landmark}
              {order.dropoffNote && <em className="mt-1 block not-italic">«&nbsp;{order.dropoffNote}&nbsp;»</em>}
            </Facts>
            <Facts title="Client">
              <strong className="block font-semibold">{order.client.name}</strong>
              {order.client.phone && phone(order.client.phone)}
              {order.recipient && (
                <span className="mt-1 block">
                  Pour {order.recipient.name}, {phone(order.recipient.phone)}
                </span>
              )}
            </Facts>
            <Facts title="Livreur">
              {order.courier ? (
                <>
                  <strong className="flex items-center gap-2 font-semibold">
                    {order.courier.name}
                    {order.courier.simulated && <DemoTag simulated />}
                  </strong>
                  {VEHICLE[order.courier.vehicle]} {order.courier.model}, {order.courier.plate}
                  {order.courier.phone && <span className="block">{phone(order.courier.phone)}</span>}
                </>
              ) : (
                SEARCH[order.search]
              )}
            </Facts>
          </div>
        </div>
        <div className="grid gap-6">
          <section aria-label="Montant" className="bg-card rounded-xl p-6">
            <ul className="grid gap-2">
              {order.items.map((item) => (
                <Row key={`${item.productId}${item.name}`} label={`${item.quantity} × ${item.name}`} value={francs(item.quantity * item.unitPrice)} />
              ))}
              {order.contents && <li className="font-semibold">{order.contents}</li>}
              <Row label={`Livraison, ${distance(order.distanceMeters)} en ${duration(order.durationSeconds)}`} value={francs(order.fee)} />
            </ul>
            <p className="mt-4 flex items-baseline justify-between border-t pt-4 text-base font-semibold">
              Total en espèces <span className="code text-3xl">{francs(order.total)}</span>
            </p>
            <p className="text-muted-foreground mt-3 text-[13px]">
              {VEHICLE[order.vehicle]}, {weight(order.weightGrams)} ({SIZE[order.size].toLowerCase()}).
              {order.carRoute && ' Trajet calculé pour une voiture : le serveur de cartes n’a pas de moteur pour ce véhicule.'}
              {order.kind === 'shop' && order.status === 'delivered' && (order.cashSettled ? ' Argent remis au commerce.' : ' Argent encore chez le livreur.')}
            </p>
          </section>
          <section aria-label="Étapes">
            <h2 className="sign mb-3 text-lg">Étapes</h2>
            <ol className="border-line/60 ml-2 grid gap-3 border-l-2 pl-5">
              {order.events.map((event, index) => (
                <li key={`${event.type}${event.at}`} className="relative flex justify-between gap-4">
                  <span className={`absolute top-1 -left-[27px] size-3 rounded-full border-2 ${index === order.events.length - 1 ? 'border-rim bg-rim' : 'border-line bg-background'}`} aria-hidden />
                  <span className="font-semibold">{EVENT[event.type]}</span>
                  <time dateTime={event.at} className="text-muted-foreground">
                    {time(event.at)}
                  </time>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}

const Facts = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title}>
    <h2 className="text-muted-foreground mb-1 text-[13px] font-semibold">{title}</h2>
    <div className="leading-relaxed">{children}</div>
  </section>
);
const Row = ({ label, value }: { label: string; value: string }) => (
  <li className="flex justify-between gap-4">
    <span>{label}</span>
    <span className="shrink-0 font-semibold">{value}</span>
  </li>
);
