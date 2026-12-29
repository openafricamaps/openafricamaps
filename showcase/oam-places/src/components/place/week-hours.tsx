import { Table, TableBody, TableCaption, TableCell, TableHead, TableRow } from '@/components/ui/table';
import { DAY_NAMES, formatDay, type Interval, type Week } from '@/domain/opening-hours';
import { cn } from '@/lib/utils';

const DAY = 24 * 60;

/** Ce qui est ouvert un jour donné, avec la fin de la nuit précédente. */
function spans(week: Week, day: number): Interval[] {
  const late = (week[(day + 6) % 7] ?? []).filter((i) => i.end > DAY).map((i) => ({ start: 0, end: i.end - DAY }));
  return [...late, ...(week[day] ?? []).map((i) => ({ start: i.start, end: Math.min(i.end, DAY) }))];
}

/** La semaine : chaque jour a sa barre de minuit à minuit, et ses heures écrites. */
export function WeekHours({ week, name, now }: { week: Week; name: string; now: { day: number; minute: number } }) {
  return (
    <Table>
      <TableCaption className="sr-only">Horaires de {name}</TableCaption>
      <TableBody>
        {week.map((intervals, day) => {
          const today = day === now.day;
          return (
            <TableRow key={DAY_NAMES[day]} className={cn('border-0', today && 'bg-accent font-medium')}>
              <TableHead scope="row" className="h-9 w-24 rounded-l-md px-3 font-[inherit] first-letter:uppercase">
                {DAY_NAMES[day]}
                {today && <span className="sr-only"> (aujourd’hui)</span>}
              </TableHead>
              <TableCell aria-hidden className="w-full px-2 max-sm:hidden">
                <span className="relative block h-2 rounded-full bg-border">
                  {spans(week, day).map(({ start, end }) => (
                    <span
                      key={start}
                      style={{ left: `${(start / DAY) * 100}%`, width: `${((end - start) / DAY) * 100}%` }}
                      className="absolute inset-y-0 rounded-full bg-open"
                    />
                  ))}
                  {today && (
                    <span
                      style={{ left: `${(now.minute / DAY) * 100}%` }}
                      className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
                    />
                  )}
                </span>
              </TableCell>
              <TableCell className="figures rounded-r-md px-3 text-right">{formatDay(intervals)}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
