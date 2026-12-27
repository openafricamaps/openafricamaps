import type { Motif } from '@contract';
import type { ReactNode } from 'react';

/** L'étal : les cuvettes posées les unes contre les autres. */
const STALL: { motif: Motif; size: number; x: number; y: number }[] = [
  { motif: 'rice', size: 340, x: 50, y: 45 },
  { motif: 'tomato', size: 236, x: 15, y: 27 },
  { motif: 'greens', size: 216, x: 84, y: 20 },
  { motif: 'juice', size: 246, x: 17, y: 61 },
  { motif: 'fish', size: 262, x: 85, y: 54 },
  { motif: 'mango', size: 204, x: 46, y: 80 },
  { motif: 'onion', size: 188, x: 50, y: 10 },
  { motif: 'bread', size: 212, x: 76, y: 87 },
  { motif: 'sack', size: 214, x: 16, y: 93 },
  { motif: 'attieke', size: 150, x: 23, y: 2 },
  { motif: 'plantain', size: 150, x: 101, y: 80 },
];

export default function OpenLayout({ children }: { children: ReactNode }) {
  return (
    <main id="contenu" className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(420px,38%)]">
      <div className="p-2 pb-0 sm:p-3 lg:pr-0 lg:pb-3">
        <div className="liner bg-plate relative h-40 overflow-hidden rounded-xl [--liner-inset:6px] [--liner:#fff3e6] [--liner-opacity:.35] before:z-10 sm:h-56 lg:h-full" aria-hidden>
          {STALL.map(({ motif, size, x, y }, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={motif}
              src={`/motifs/${motif}.svg`}
              alt=""
              className="rim-in absolute max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[#fff3e6]/25 max-lg:scale-[.62]"
              style={{ width: size, left: `${x}%`, top: `${y}%`, animationDelay: `${index * 45}ms` }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">{children}</div>
      </div>
    </main>
  );
}
