'use client';

import { Chart } from '@/components/keyframery/chart';
import { KIND_NAMES } from '@/domain/contribution';
import type { Statistics } from '@/server/admin';

const CONFIG = {
  new_place: { label: KIND_NAMES.new_place, color: 'var(--chart-1)' },
  edit: { label: KIND_NAMES.edit, color: 'var(--chart-2)' },
  report: { label: KIND_NAMES.report, color: 'var(--chart-3)' },
};

const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Contributions reçues par semaine. Les mêmes chiffres sont dans le tableau dessous. */
export function WeeklyChart({ weeks }: { weeks: Statistics['weeks'] }) {
  return (
    <>
      <Chart
        data={weeks}
        config={CONFIG}
        categoryKey="week"
        type="bar"
        stacked
        aria-label="Contributions reçues chaque semaine, par genre"
        formatCategory={(week) => day(String(week))}
        formatTick={(value) => (Number.isInteger(value) ? String(value) : '')}
        className="[--chart-height:17rem]"
      />
      <details className="mt-3">
        <summary className="link w-fit cursor-pointer py-2 text-muted-foreground">Voir les chiffres</summary>
        <table className="figures mt-2 w-full max-w-lg text-left">
          <thead className="text-sm text-muted-foreground">
            <tr className="border-b [&_th]:py-2 [&_th]:font-semibold">
              <th scope="col">Semaine du</th>
              {Object.values(CONFIG).map((series) => (
                <th key={series.label} scope="col" className="text-right">
                  {series.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.week} className="border-b [&_td]:py-1.5 [&_td]:text-right">
                <th scope="row" className="font-normal">
                  {day(week.week)}
                </th>
                <td>{week.new_place}</td>
                <td>{week.edit}</td>
                <td>{week.report}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
