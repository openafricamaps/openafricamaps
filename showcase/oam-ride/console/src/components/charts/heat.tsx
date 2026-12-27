import type { Stats } from '@contract';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';

const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const STEPS = ['bg-(--heat-0)', 'bg-(--heat-1)', 'bg-(--heat-2)', 'bg-(--heat-3)', 'bg-(--heat-4)'];

/** Sept jours, vingt-quatre heures : un vrai tableau, lisible aussi sans la couleur. */
export function Heat({ hours }: { hours: Stats['hours'] }) {
  const grid = DAYS.map((_, weekday) =>
    Array.from({ length: 24 }, (_, hour) => hours.find((one) => one.weekday === weekday && one.hour === hour)?.rides ?? 0),
  );
  const most = Math.max(1, ...grid.flat());
  const step = (rides: number) => (rides === 0 ? 0 : Math.min(4, Math.ceil((rides / most) * 4)));
  const [best] = [...hours].sort((a, b) => b.rides - a.rides);
  return (
    <div>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[40rem] table-fixed border-separate border-spacing-[2px]">
          <caption className="sr-only">Nombre de commandes par jour de la semaine et par heure</caption>
          <thead>
            <tr>
              <th className="w-20" />
              {Array.from({ length: 24 }, (_, hour) => (
                <th key={hour} scope="col" className="text-muted-foreground h-6 text-xs font-semibold">
                  <span className={cn(hour % 3 !== 0 && 'sr-only')}>{hour} h</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, weekday) => (
              <tr key={weekday}>
                <th scope="row" className="pr-2 text-left text-sm font-semibold first-letter:uppercase">
                  {DAYS[weekday]}
                </th>
                {row.map((rides, hour) => (
                  <td
                    key={hour}
                    title={`${DAYS[weekday]}, ${hour} h : ${plural(rides, 'commande')}`}
                    className={cn('hover:outline-foreground h-8 rounded-[3px] hover:outline-2', STEPS[step(rides)])}
                  >
                    <span className="sr-only">{rides}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground">
          {best && `Le plus fort : ${DAYS[best.weekday]} à ${best.hour} h, ${plural(best.rides, 'commande')}.`}
        </p>
        <p className="flex items-center gap-1" aria-hidden>
          <span className="text-muted-foreground mr-1">Aucune</span>
          {STEPS.map((color) => (
            <span key={color} className={cn('size-4 rounded-[3px]', color)} />
          ))}
          <span className="text-muted-foreground ml-1">{plural(most, 'commande')}</span>
        </p>
      </div>
    </div>
  );
}
