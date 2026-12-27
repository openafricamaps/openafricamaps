'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { count, francs } from '@/lib/format';

export interface BarRow {
  /** Sous l'axe. */
  label: string;
  /** En tête de l'infobulle. */
  full: string;
  value: number;
  /** Une seconde ligne dans l'infobulle. */
  note?: string;
}

/**
 * Une seule série, une seule teinte. Le tableau sous le graphique dit la même
 * chose à qui ne le voit pas.
 */
export function Bars({ rows, money = false, name, height = 240, every }: { rows: BarRow[]; money?: boolean; name: string; height?: number; every?: number }) {
  const format = money ? francs : count;
  return (
    <figure>
      <div style={{ height }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
          <BarChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={every ? every - 1 : 'preserveStartEnd'} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} dy={4} />
            <YAxis width={money ? 58 : 30} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={(value: number) => count(value)} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
            <Tooltip
              cursor={{ fill: 'var(--muted)' }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as BarRow | undefined;
                if (!active || !row) return null;
                return (
                  <div className="bg-plate text-plate-foreground rounded-lg px-3 py-2">
                    <p className="text-[13px] opacity-85">{row.full}</p>
                    <p className="text-base font-semibold">{format(row.value)}</p>
                    {row.note && <p className="text-[13px] opacity-85">{row.note}</p>}
                  </div>
                );
              }}
            />
            <Bar dataKey="value" name={name} fill="var(--chart)" radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3">
        <summary className="text-muted-foreground focus-visible:ring-ring/60 w-fit cursor-pointer rounded text-[13px] font-semibold outline-none focus-visible:ring-[3px]">Voir les chiffres</summary>
        <table className="mt-2 w-full max-w-md">
          <caption className="sr-only">{name}</caption>
          <tbody>
            {rows.map((row) => (
              <tr key={row.full} className="border-t">
                <th scope="row" className="py-1.5 text-left font-normal">
                  {row.full}
                </th>
                <td className="py-1.5 text-right font-semibold">{format(row.value)}</td>
                <td className="text-muted-foreground py-1.5 pl-4 text-right">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
