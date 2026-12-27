'use client';

import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type SheetStop = 'peek' | 'half' | 'full';

const ORDER: SheetStop[] = ['peek', 'half', 'full'];
const NEXT_LABEL: Record<SheetStop, string> = {
  peek: 'Ouvrir la liste',
  half: 'Agrandir la liste',
  full: 'Réduire la liste',
};

/** Part de la feuille cachée sous l'écran, pour chaque arrêt. */
const HIDDEN: Record<SheetStop, string> = {
  peek: 'calc(100% - 7.75rem)',
  half: '46%',
  full: '0%',
};

/**
 * Sur un téléphone, une feuille qui glisse au-dessus de la carte et s'arrête à
 * trois hauteurs. Sur un écran large, une simple colonne. La poignée se tire
 * au doigt, et c'est aussi un bouton pour le clavier.
 */
export function Sheet({
  stop,
  onStop,
  header,
  children,
}: {
  stop: SheetStop;
  onStop: (stop: SheetStop) => void;
  header: ReactNode;
  children: ReactNode;
}) {
  const sheet = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number; from: number; at: number; speed: number; moved: boolean } | null>(null);
  const [offset, setOffset] = useState<number | null>(null);

  const start = (event: PointerEvent) => {
    if (!sheet.current || (event.target as HTMLElement).closest('a, [data-no-drag]')) return;
    const top = new DOMMatrix(getComputedStyle(sheet.current).transform).m42;
    drag.current = { y: event.clientY, from: top, at: event.timeStamp, speed: 0, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    const current = drag.current;
    if (!current || !sheet.current) return;
    const delta = event.clientY - current.y;
    if (!current.moved && Math.abs(delta) < 6) return;
    const next = Math.max(0, Math.min(sheet.current.offsetHeight - 80, current.from + delta));
    const elapsed = Math.max(1, event.timeStamp - current.at);
    current.speed = (next - (offset ?? current.from)) / elapsed;
    current.at = event.timeStamp;
    current.moved = true;
    setOffset(next);
  };
  const end = (event: PointerEvent) => {
    const current = drag.current;
    drag.current = null;
    if (!current?.moved || !sheet.current || offset === null) return;
    const height = sheet.current.offsetHeight;
    // Un geste vif va plus loin que le doigt ; un doigt arrêté reste où il est.
    const speed = event.timeStamp - current.at > 90 ? 0 : current.speed;
    const landing = offset + speed * 160;
    const stops = { full: 0, half: height * 0.46, peek: height - 124 };
    const nearest = ORDER.reduce((best, s) =>
      Math.abs(stops[s] - landing) < Math.abs(stops[best] - landing) ? s : best,
    );
    setOffset(null);
    onStop(nearest);
  };

  return (
    <section
      ref={sheet}
      aria-label="Résultats"
      data-stop={stop}
      style={{ transform: `translateY(${offset === null ? HIDDEN[stop] : `${offset}px`})` }}
      className={cn(
        'absolute inset-x-0 bottom-0 z-20 flex h-[92%] flex-col rounded-t-xl bg-background shadow-[0_-1px_0_var(--border),0_-10px_30px_rgb(10_18_40/0.16)]',
        'md:static md:h-auto md:w-[25rem] md:shrink-0 md:transform-none! md:rounded-none md:border-r md:shadow-none lg:w-[27rem]',
        offset === null &&
          'transition-transform duration-[calc(460ms*var(--kf-speed,1))] ease-house motion-reduce:transition-none',
      )}
    >
      <div
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className="shrink-0 touch-none md:touch-auto"
      >
        <button
          type="button"
          onClick={() => onStop(stop === 'full' ? 'peek' : stop === 'half' ? 'full' : 'half')}
          className="group grid h-7 w-full cursor-grab place-items-center active:cursor-grabbing md:hidden"
        >
          <span className="sr-only">{NEXT_LABEL[stop]}</span>
          <span className="h-1.5 w-11 rounded-full bg-input transition-[width] group-active:w-14" />
        </button>
        {header}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        // La partie cachée sous l'écran ne doit pas cacher la fin de la liste.
        style={{ paddingBottom: stop === 'half' ? '46%' : undefined }}
      >
        {children}
      </div>
    </section>
  );
}
