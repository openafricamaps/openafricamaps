'use client';

import type { Hours } from '@contract';
import { Copy, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { DAYS } from '@/lib/format';

/** Une semaine d'ouverture. Fermer après minuit s'écrit simplement : 18:00 à 02:00. */
export function HoursField({ value, onChange }: { value: Hours; onChange: (hours: Hours) => void }) {
  const setDay = (day: number, spans: Hours[number]) => onChange(value.map((old, index) => (index === day ? spans : old)));
  return (
    <div className="grid justify-items-start gap-2">
    <ul className="w-full divide-y">
      {DAYS.map((name, day) => {
        const spans = value[day] ?? [];
        return (
          <li key={name} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-2.5">
            <label className="flex h-10 w-32 cursor-pointer items-center gap-2.5 font-semibold">
              <Switch checked={spans.length > 0} onCheckedChange={(on) => setDay(day, on ? [{ from: '08:00', to: '20:00' }] : [])} aria-label={`Ouvert le ${name.toLowerCase()}`} />
              {name}
            </label>
            <div className="grid gap-2">
              {spans.length === 0 && <p className="text-muted-foreground flex h-10 items-center">Fermé</p>}
              {spans.map((span, index) => {
                const edit = (part: Partial<typeof span>) => setDay(day, spans.map((old, at) => (at === index ? { ...old, ...part } : old)));
                return (
                  <div key={index} className="flex items-center gap-2">
                    <Input type="time" required value={span.from} aria-label={`${name}, ouverture`} className="w-28" onChange={(event) => edit({ from: event.target.value })} />
                    <span className="text-muted-foreground">à</span>
                    <Input type="time" required value={span.to} aria-label={`${name}, fermeture`} className="w-28" onChange={(event) => edit({ to: event.target.value })} />
                    {spans.length > 1 && (
                      <Button variant="ghost" size="icon-sm" aria-label="Retirer cette plage" onClick={() => setDay(day, spans.filter((_, at) => at !== index))}>
                        <X aria-hidden />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            {spans.length > 0 && spans.length < 3 && (
              <Button variant="ghost" size="icon" className="ml-auto" title="Ajouter une plage" aria-label={`${name}, ajouter une plage`} onClick={() => setDay(day, [...spans, { from: '18:00', to: '22:00' }])}>
                <Plus aria-hidden />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
    <Button variant="outline" size="sm" onClick={() => onChange(value.map(() => value[0] ?? []))}>
      <Copy aria-hidden />
      Copier le lundi sur toute la semaine
    </Button>
    </div>
  );
}
