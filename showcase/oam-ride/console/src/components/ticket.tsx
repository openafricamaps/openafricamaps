import type { Fare } from '@contract';
import { count, francs } from '@/lib/format';

/** Le ticket du compteur : ce qui compose un prix, ligne à ligne. */
export function Ticket({ fare, title, note }: { fare: Fare; title: string; note?: string }) {
  return (
    <div className="bg-board text-board-foreground overflow-hidden rounded-lg">
      <div className="text-taxi checker" />
      <div className="px-5 pt-4 pb-5">
        <p className="text-board-muted text-sm">{title}</p>
        <p className="meter text-taxi text-5xl leading-tight">
          {count(fare.amount)} <span className="text-board-muted text-xl">FCFA</span>
        </p>
        <dl className="border-board-line mt-3 space-y-1.5 border-t pt-3 text-sm">
          {fare.lines.map((line) => (
            <div key={line.label} className="flex justify-between gap-4">
              <dt className="text-board-muted">{line.label}</dt>
              <dd className="meter text-base">{francs(line.amount)}</dd>
            </div>
          ))}
        </dl>
        {note && <p className="text-board-muted mt-3 text-sm">{note}</p>}
      </div>
    </div>
  );
}
