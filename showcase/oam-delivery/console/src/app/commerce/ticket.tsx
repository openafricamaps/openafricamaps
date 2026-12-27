'use client';

import type { Order } from '@contract';
import { Check, Minus, Phone, Plus, Search } from 'lucide-react';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { RimProgress } from '@/components/basin';
import { DemoTag } from '@/components/tags';
import { Button } from '@/components/ui/button';
import { francs, phone, plural, SEARCH, time, VEHICLE } from '@/lib/format';
import { cn } from '@/lib/utils';
import { acceptOrder, readyOrder, searchAgain, type Outcome } from '@/server/actions';
import { RefuseDialog } from './refuse';

/** Le bon de commande, écrit gros : le code, puis ce qu'il faut préparer. */
export function Ticket({ order, now, prepMinutes, onChange }: { order: Order; now: number; prepMinutes: number; onChange: (order: Order) => void }) {
  const [pending, start] = useTransition();
  const [prep, setPrep] = useState(prepMinutes);
  const act = (run: () => Promise<Outcome<Order>>) =>
    start(async () => {
      const outcome = await run().catch(() => ({ ok: false as const, message: 'Pas de réponse. Vérifiez le réseau.' }));
      if (outcome.ok) onChange(outcome.value);
      else toast.error(outcome.message);
    });
  const fresh = order.status === 'placed';

  return (
    <li
      className={cn(
        'rim-in liner bg-card rounded-xl p-5 [--liner-inset:6px] [--liner:var(--line)]',
        fresh ? '[--liner-opacity:.75]' : '[--liner-opacity:.28]',
      )}
      data-testid={`ticket-${order.code.replace(' ', '')}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="code text-[3.6rem]">{order.code}</p>
          <p className="text-muted-foreground mt-1.5 flex items-center gap-2 text-base">
            {order.client.name}
            {order.demo && <DemoTag />}
          </p>
        </div>
        <Clock order={order} now={now} />
      </div>

      <ul className="mt-4 grid gap-1.5 border-t pt-4">
        {order.items.map((item) => (
          <li key={`${item.productId}${item.name}`} className="flex items-baseline gap-3 text-[1.4rem] leading-tight font-semibold">
            <span className="text-rim w-8 shrink-0 text-right">{item.quantity}</span>
            <span>{item.name}</span>
          </li>
        ))}
      </ul>

      <p className="text-muted-foreground mt-4 text-base">
        À recevoir du livreur <strong className="text-foreground font-semibold">{francs(order.itemsTotal)}</strong>
      </p>

      {fresh ? (
        <div className="mt-4 grid gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-base font-semibold" id={`prep-${order.id}`}>
              Prête dans
            </span>
            <span role="group" aria-labelledby={`prep-${order.id}`} className="flex items-center gap-1">
              <Button variant="outline" size="icon" aria-label="Cinq minutes de moins" disabled={prep < 5} onClick={() => setPrep(Math.max(0, prep - 5))}>
                <Minus aria-hidden />
              </Button>
              <output className="w-20 text-center text-xl font-bold">{prep ? `${prep} min` : 'tout de suite'}</output>
              <Button variant="outline" size="icon" aria-label="Cinq minutes de plus" disabled={prep > 170} onClick={() => setPrep(prep + 5)}>
                <Plus aria-hidden />
              </Button>
            </span>
          </div>
          <Button size="counter" disabled={pending} onClick={() => act(() => acceptOrder(order.id, prep))}>
            Accepter
          </Button>
          <RefuseDialog order={order} onChange={onChange} />
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          <CourierLine order={order} pending={pending} onSearch={() => act(() => searchAgain(order.id))} />
          {order.status === 'preparing' && (
            <>
              <Button variant="leaf" size="counter" disabled={pending} onClick={() => act(() => readyOrder(order.id))}>
                <Check className="size-6" aria-hidden />
                C’est prêt
              </Button>
              {!order.courier && <RefuseDialog order={order} onChange={onChange} />}
            </>
          )}
        </div>
      )}
    </li>
  );
}

/** Une nouvelle commande dit depuis quand elle attend ; en cuisine, le bord de la cuvette se remplit. */
function Clock({ order, now }: { order: Order; now: number }) {
  if (order.status === 'placed') {
    const minutes = Math.floor((now - Date.parse(order.createdAt)) / 60_000);
    return (
      <p className={cn('text-right text-base font-semibold', minutes >= 4 ? 'text-destructive' : 'text-clay')}>
        {minutes < 1 ? 'À l’instant' : `Attend depuis ${minutes} min`}
      </p>
    );
  }
  if (order.status === 'ready') {
    return (
      <RimProgress share={1} size={84} tone="leaf" label="Préparation">
        <Check className="text-leaf size-8" aria-label="Prête" />
      </RimProgress>
    );
  }
  const accepted = order.events.findLast(({ type }) => type === 'accepted');
  const from = Date.parse(accepted?.at ?? order.createdAt);
  const to = order.readyAt ? Date.parse(order.readyAt) : from;
  const left = Math.ceil((to - now) / 60_000);
  return (
    <RimProgress share={to > from ? (now - from) / (to - from) : 1} size={84} tone={left < 0 ? 'clay' : 'rim'} label="Préparation">
      <span className={cn('block text-center', left < 0 && 'text-clay')}>
        <span className="code block text-3xl">{Math.abs(left)}</span>
        <span className="block text-[11px] leading-none font-semibold">{left < 0 ? 'de retard' : 'min'}</span>
      </span>
    </RimProgress>
  );
}

function CourierLine({ order, pending, onSearch }: { order: Order; pending: boolean; onSearch: () => void }) {
  const { courier } = order;
  if (!courier) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className={cn('text-base font-semibold', order.search === 'none' ? 'text-destructive' : 'text-muted-foreground')}>{SEARCH[order.search]}</p>
        {order.search === 'none' && (
          <Button variant="outline" size="sm" disabled={pending} onClick={onSearch}>
            <Search aria-hidden />
            Relancer
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className={cn('rounded-lg px-4 py-3', order.courierArrived ? 'bg-leaf-soft text-leaf' : 'bg-muted')}>
      <p className="text-lg leading-snug font-semibold">
        {order.courierArrived ? `${courier.name} est là` : `${courier.name} arrive`}
        {!order.courierArrived && order.eta && <> vers {time(order.eta.arriveAt)}</>}
      </p>
      <p className={cn('mt-0.5 flex flex-wrap items-center gap-x-3 text-[13px]', !order.courierArrived && 'text-muted-foreground')}>
        {VEHICLE[courier.vehicle]} {courier.model}, {courier.plate}
        {courier.phone && (
          <a href={`tel:${courier.phone}`} className="inline-flex items-center gap-1 underline underline-offset-4">
            <Phone className="size-3.5" aria-hidden />
            {phone(courier.phone)}
          </a>
        )}
        {courier.simulated && <DemoTag simulated />}
      </p>
    </div>
  );
}

export function Leaving({ order }: { order: Order }) {
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3.5 text-base">
      <span className="code w-24 text-3xl">{order.code}</span>
      <span className="min-w-40 flex-1 font-semibold">
        {order.courier?.name}
        <span className="text-muted-foreground block text-[13px] font-normal">
          {plural(order.items.reduce((sum, { quantity }) => sum + quantity, 0), 'article')} pour {order.dropoff.area}
        </span>
      </span>
      <span className="text-muted-foreground">
        {order.courierArrived ? 'Devant la porte' : order.eta ? `Arrive vers ${time(order.eta.arriveAt)}` : 'En route'}
      </span>
      <span className="font-semibold">{francs(order.itemsTotal)} à recevoir</span>
    </li>
  );
}
