'use client';

import { Copy, Plus, X } from 'lucide-react';
import { Switch } from '@/components/keyframery/switch';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { DAY_NAMES, type Interval, type Week } from '@/domain/opening-hours';
import { TextInput } from './field';

const DAY = 1440;
const toText = (minutes: number) =>
  `${String(Math.floor((minutes % DAY) / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const toMinutes = (text: string) => {
  const [hours = 0, minutes = 0] = text.split(':').map(Number);
  return hours * 60 + minutes;
};

/** 22 h à 2 h finit le lendemain, et minuit est la fin du jour. */
const interval = (start: number, end: number): Interval => ({ start, end: end <= start ? end + DAY : end });

const USUAL: Interval = { start: 8 * 60, end: 18 * 60 };

/** Une semaine d'horaires, jour par jour, avec la pause de midi si besoin. */
export function HoursEditor({ week, onChange }: { week: Week; onChange: (week: Week) => void }) {
  const setDay = (day: number, intervals: Interval[]) =>
    onChange(week.map((current, i) => (i === day ? intervals : current)));
  const firstOpen = week.findIndex((day) => day.length > 0);

  return (
    <div>
      <ul className="divide-y border-y">
        {week.map((intervals, day) => (
          <li key={DAY_NAMES[day]} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-2.5">
            <Label className="h-11 w-36 cursor-pointer gap-3 md:h-10">
              <Switch
                checked={intervals.length > 0}
                onCheckedChange={(open) => setDay(day, open ? [week[firstOpen]?.[0] ?? USUAL] : [])}
              />
              <span className="first-letter:uppercase">{DAY_NAMES[day]}</span>
            </Label>
            {intervals.length === 0 ? (
              <span className="flex h-11 items-center text-sm text-muted-foreground md:h-10">Fermé</span>
            ) : (
              <div className="flex flex-col gap-2">
                {intervals.map((hours, i) => {
                  const change = (next: Interval) =>
                    setDay(
                      day,
                      intervals.map((current, j) => (j === i ? next : current)),
                    );
                  const which = intervals.length > 1 ? `, plage ${i + 1}` : '';
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <TextInput
                        type="time"
                        required
                        aria-label={`Ouverture le ${DAY_NAMES[day]}${which}`}
                        value={toText(hours.start)}
                        onChange={(e) => e.target.value && change(interval(toMinutes(e.target.value), hours.end % DAY))}
                        className="figures w-[7.25rem] px-2.5"
                      />
                      <span aria-hidden>–</span>
                      <TextInput
                        type="time"
                        required
                        aria-label={`Fermeture le ${DAY_NAMES[day]}${which}`}
                        value={toText(hours.end)}
                        onChange={(e) => e.target.value && change(interval(hours.start, toMinutes(e.target.value)))}
                        className="figures w-[7.25rem] px-2.5"
                      />
                      {i === 0 && intervals.length === 1 ? (
                        <Button
                          look="quiet"
                          size="icon"
                          aria-label={`Ajouter une plage le ${DAY_NAMES[day]}`}
                          onClick={() => setDay(day, [{ start: hours.start, end: 12 * 60 }, { start: 15 * 60, end: 18 * 60 }])}
                        >
                          <Plus aria-hidden />
                        </Button>
                      ) : (
                        <Button
                          look="quiet"
                          size="icon"
                          aria-label={`Retirer la plage ${i + 1} du ${DAY_NAMES[day]}`}
                          onClick={() => setDay(day, intervals.filter((_, j) => j !== i))}
                        >
                          <X aria-hidden />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <Button
          look="outline"
          size="sm"
          disabled={firstOpen < 0}
          onClick={() => onChange(week.map(() => week[firstOpen]!.map((i) => ({ ...i }))))}
        >
          <Copy aria-hidden />
          {firstOpen < 0 ? 'Copier sur tous les jours' : `Copier ${DAY_NAMES[firstOpen]} sur tous les jours`}
        </Button>
        <Button look="outline" size="sm" onClick={() => onChange(week.map(() => [{ start: 0, end: DAY }]))}>
          Ouvert jour et nuit
        </Button>
      </div>
    </div>
  );
}
