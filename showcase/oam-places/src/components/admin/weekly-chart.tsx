'use client';

import { Chart } from '@/components/keyframery/chart';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
        <Table className="figures mt-1 max-w-lg">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Semaine du</TableHead>
              {Object.values(CONFIG).map((series) => (
                <TableHead key={series.label} scope="col" className="text-right">
                  {series.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {weeks.map((week) => (
              <TableRow key={week.week}>
                <TableHead scope="row" className="h-9 font-normal">
                  {day(week.week)}
                </TableHead>
                <TableCell className="text-right">{week.new_place}</TableCell>
                <TableCell className="text-right">{week.edit}</TableCell>
                <TableCell className="text-right">{week.report}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </>
  );
}
