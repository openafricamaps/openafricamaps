'use client';

import type { Tariff } from '@contract';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { francs, VEHICLE } from '@/lib/format';
import { saveTariff } from '@/server/actions';

/** Les champs, dans l'unité que l'on dit ; l'API garde des mètres et des grammes. */
const FIELDS = [
  { name: 'base', label: 'Départ (F)', scale: 1, step: 25 },
  { name: 'includedMeters', label: 'Kilomètres compris', scale: 1000, step: 0.5 },
  { name: 'perKm', label: 'Kilomètre suivant (F)', scale: 1, step: 25 },
  { name: 'maxOrders', label: 'Commandes à la fois', scale: 1, step: 1 },
  { name: 'maxWeightGrams', label: 'Charge (kg)', scale: 1000, step: 1 },
] as const;

/** Le même calcul que l'API, pour voir l'effet avant d'enregistrer. L'API refait toujours le sien. */
const example = (tariff: Tariff, meters: number) =>
  Math.round((tariff.base + (Math.max(0, meters - tariff.includedMeters) / 1000) * tariff.perKm) / 25) * 25;

export function TariffForm({ tariff }: { tariff: Tariff }) {
  const [draft, setDraft] = useState(tariff);
  const [pending, start] = useTransition();
  const changed = FIELDS.some(({ name }) => draft[name] !== tariff[name]);
  return (
    <li className="bg-card rounded-xl p-6">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          start(async () => {
            const outcome = await saveTariff(draft);
            if (outcome.ok) toast.success(`Tarif ${VEHICLE[tariff.vehicle].toLowerCase()} enregistré.`);
            else toast.error(outcome.message);
          });
        }}
      >
        <h2 className="sign text-lg">{VEHICLE[tariff.vehicle]}</h2>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {FIELDS.map(({ name, label, scale, step }) => (
            <div key={name} className="grid content-end gap-1.5">
              <Label htmlFor={`${tariff.vehicle}-${name}`}>{label}</Label>
              <Input
                id={`${tariff.vehicle}-${name}`}
                type="number"
                required
                min={name === 'maxOrders' || name === 'maxWeightGrams' ? 1 : 0}
                step={step}
                value={Number.isNaN(draft[name]) ? '' : draft[name] / scale}
                onChange={(event) => setDraft({ ...draft, [name]: Math.round(event.target.valueAsNumber * scale) })}
              />
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-muted-foreground">
            {[2, 5, 10].map((km, index) => (
              <span key={km}>
                {index > 0 && ', '}
                {km} km <strong className="text-foreground font-semibold">{francs(example(draft, km * 1000) || 0)}</strong>
              </span>
            ))}
          </p>
          <Button type="submit" disabled={!changed || pending}>
            Enregistrer
          </Button>
        </div>
      </form>
    </li>
  );
}
