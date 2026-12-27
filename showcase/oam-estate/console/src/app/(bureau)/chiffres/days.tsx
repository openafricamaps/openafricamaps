'use client';

import { useState } from 'react';
import { plural } from '@/lib/format';

const long = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
const short = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short' });

/** Une barre par jour. La même chose se lit en tableau sous le graphique. */
export function Days({ days }: { days: { day: string; count: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(4, ...days.map((one) => one.count));
  const chosen = at === null ? null : days[at];
  return (
    <div>
      <p className="h-6 font-semibold" aria-live="polite">
        {chosen && `${long.format(new Date(chosen.day))} : ${plural(chosen.count, 'annonce')}`}
      </p>
      <div className="border-field relative flex h-44 items-end border-b" onPointerLeave={() => setAt(null)} aria-hidden>
        <span className="text-soft absolute top-0 right-0 text-sm">{top}</span>
        <span className="border-line absolute inset-x-0 top-0 border-t" />
        {days.map((one, index) => (
          // La colonne entière répond au doigt, pas seulement la barre.
          <span key={one.day} className="relative flex h-full flex-1 items-end px-px" onPointerEnter={() => setAt(index)} onPointerDown={() => setAt(index)}>
            <span
              className={`bg-olive w-full rounded-t-[3px] ${at !== null && at !== index ? 'opacity-45' : ''}`}
              style={{ height: `${(one.count / top) * 100}%` }}
            />
          </span>
        ))}
      </div>
      <p className="text-soft mt-1.5 flex justify-between text-sm" aria-hidden>
        <span>{short.format(new Date(days[0]!.day))}</span>
        <span>{short.format(new Date(days.at(-1)!.day))}</span>
      </p>
      <details className="mt-3">
        <summary className="text-soft inline-flex h-11 cursor-pointer items-center underline underline-offset-2">Voir le tableau</summary>
        <table className="mt-1 w-full max-w-sm">
          <thead>
            <tr className="text-soft text-left">
              <th className="py-1 font-normal">Jour</th>
              <th className="py-1 text-right font-normal">Annonces</th>
            </tr>
          </thead>
          <tbody>
            {days.toReversed().map((one) => (
              <tr key={one.day} className="border-line border-t">
                <td className="py-1.5">{long.format(new Date(one.day))}</td>
                <td className="py-1.5 text-right font-semibold">{one.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
