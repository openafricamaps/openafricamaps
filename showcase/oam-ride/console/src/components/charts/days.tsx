'use client';

import type { Stats } from '@contract';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import { Button } from '@/components/ui/button';
import { axisDay, count, francs, plural } from '@/lib/format';

type Day = Stats['days'][number];
const tick = { fill: 'var(--muted-foreground)', fontSize: 13 };

/** Deux graphiques sur les mêmes jours : le nombre et l'argent n'ont pas la même échelle. */
export function DaysChart({ days }: { days: Day[] }) {
  const [table, setTable] = useState(false);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <ul className="flex gap-5 text-sm font-semibold">
          <li className="flex items-center gap-2">
            <span className="bg-plot size-3 rounded-[2px]" /> Terminées
          </li>
          <li className="flex items-center gap-2">
            <span className="bg-plot-soft size-3 rounded-[2px]" /> Perdues
          </li>
        </ul>
        <Button variant="ghost" className="h-10" aria-pressed={table} onClick={() => setTable(!table)}>
          {table ? 'Voir les graphiques' : 'Voir le tableau'}
        </Button>
      </div>
      {table ? (
        <div className="max-h-96 overflow-auto rounded-md border">
          <table className="w-full text-left">
            <thead className="bg-muted sticky top-0">
              <tr className="[&>th]:px-4 [&>th]:py-2 [&>th]:font-semibold">
                <th scope="col">Jour</th>
                <th scope="col" className="text-right">
                  Terminées
                </th>
                <th scope="col" className="text-right">
                  Perdues
                </th>
                <th scope="col" className="text-right">
                  Payé
                </th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((day) => (
                <tr key={day.day} className="border-t [&>td]:px-4 [&>td]:py-2">
                  <td>{axisDay(day.day)}</td>
                  <td className="meter text-right text-lg">{count(day.completed)}</td>
                  <td className="meter text-right text-lg">{count(day.lost)}</td>
                  <td className="meter text-right text-lg">{francs(day.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div role="img" aria-label={`Courses et recettes sur ${days.length} jours. Le tableau donne chaque valeur.`}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={days} syncId="days" margin={{ top: 4, right: 0, left: 0, bottom: 8 }} barCategoryGap="22%" accessibilityLayer={false}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="day" hide />
              <YAxis width={64} tick={tick} axisLine={false} tickLine={false} allowDecimals={false} tickCount={4} />
              <Tooltip content={Label} cursor={{ fill: 'var(--muted)' }} isAnimationActive={false} />
              <Bar dataKey="completed" stackId="rides" fill="var(--plot)" stroke="var(--card)" strokeWidth={1} maxBarSize={34} isAnimationActive={false} />
              <Bar dataKey="lost" stackId="rides" fill="var(--plot-soft)" stroke="var(--card)" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
          <p className="mt-4 mb-1 text-sm font-semibold">Payé aux chauffeurs, en francs CFA</p>
          <ResponsiveContainer width="100%" height={150}>
            <BarChart data={days} syncId="days" margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="22%" accessibilityLayer={false}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="day" tickFormatter={axisDay} tick={tick} axisLine={{ stroke: 'var(--input)' }} tickLine={false} minTickGap={28} />
              <YAxis width={64} tick={tick} axisLine={false} tickLine={false} tickCount={3} tickFormatter={count} />
              <Tooltip content={() => null} cursor={{ fill: 'var(--muted)' }} isAnimationActive={false} />
              <Bar dataKey="revenue" fill="var(--plot)" radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function Label({ active, payload }: TooltipContentProps) {
  const day = payload?.[0]?.payload as Day | undefined;
  if (!active || !day) return null;
  return (
    <div className="bg-board text-board-foreground rounded-md px-3 py-2 text-sm">
      <p className="font-semibold">{axisDay(day.day)}</p>
      <p>{plural(day.completed, 'terminée')}</p>
      <p>{plural(day.lost, 'perdue')}</p>
      <p className="meter text-taxi text-lg">{francs(day.revenue)}</p>
    </div>
  );
}
