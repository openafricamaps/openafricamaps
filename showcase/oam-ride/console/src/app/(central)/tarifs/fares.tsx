'use client';

import type { Fare, FareRule } from '@contract';
import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Ticket } from '@/components/ticket';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { VehicleArt } from '@/components/vehicle-art';
import { distance, duration, KIND, shortDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { saveFare, tryFare } from '@/server/actions';

type Rule = FareRule & { updatedAt: string };
type Amount = 'base' | 'perKm' | 'perMinute' | 'minimum' | 'nightPercent';

const FIELDS: { key: Amount; label: string; hint: string; unit: string; max: number }[] = [
  { key: 'base', label: 'Prise en charge', hint: 'Au départ, quelle que soit la distance', unit: 'F', max: 10_000 },
  { key: 'perKm', label: 'Le kilomètre', hint: 'Mesuré sur la route', unit: 'F', max: 5_000 },
  { key: 'perMinute', label: 'La minute', hint: 'Durée prévue à la commande', unit: 'F', max: 1_000 },
  { key: 'minimum', label: 'Prix minimum', hint: 'Pour les trajets très courts', unit: 'F', max: 20_000 },
  { key: 'nightPercent', label: 'Majoration de nuit', hint: 'De 22 h à 5 h', unit: '%', max: 100 },
];

/** Le trajet d'essai est commun : on compare la moto et le taxi sur la même course. */
export function Fares({ fares }: { fares: Rule[] }) {
  const [km, setKm] = useState(6);
  const [minutes, setMinutes] = useState(15);
  const [night, setNight] = useState(false);
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        {fares.map((rule) => (
          <FarePanel key={`${rule.kind}${rule.updatedAt}`} saved={rule} trip={{ km, minutes, night }} />
        ))}
      </div>
      <fieldset className="bg-card rounded-lg border p-5">
        <legend className="font-display float-left mb-3 text-xl font-bold">Trajet d’essai</legend>
        <div className="clear-left grid items-end gap-x-10 gap-y-5 md:grid-cols-[1fr_1fr_auto]">
          <Slider label="Distance" value={km} min={0.5} max={30} step={0.5} text={distance(km * 1000)} onChange={setKm} />
          <Slider label="Durée" value={minutes} min={2} max={90} step={1} text={duration(minutes * 60)} onChange={setMinutes} />
          <label className="flex h-11 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              checked={night}
              onChange={(event) => setNight(event.target.checked)}
              className="accent-foreground dark:accent-taxi size-5"
            />
            La nuit
          </label>
        </div>
      </fieldset>
    </div>
  );
}

function FarePanel({ saved, trip }: { saved: Rule; trip: { km: number; minutes: number; night: boolean } }) {
  const [text, setText] = useState(() => Object.fromEntries(FIELDS.map(({ key }) => [key, String(saved[key])])) as Record<Amount, string>);
  const [fare, setFare] = useState<Fare | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const { kind } = saved;

  const wrong = FIELDS.find(({ key, max }) => !/^\d+$/.test(text[key]) || Number(text[key]) > max);
  const changed = FIELDS.some(({ key }) => text[key] !== String(saved[key]));
  const rule = wrong ? null : { kind, ...(Object.fromEntries(FIELDS.map(({ key }) => [key, Number(text[key])])) as Record<Amount, number>) };
  const asked = rule && JSON.stringify([rule, trip]);

  // Le serveur calcule : la console n'a pas de copie du calcul à tenir à jour.
  useEffect(() => {
    if (!asked) return undefined;
    let current = true;
    const timer = setTimeout(async () => {
      const [fareRule, { km, minutes, night }] = JSON.parse(asked) as [FareRule, typeof trip];
      const outcome = await tryFare(fareRule, {
        distanceMeters: Math.round(km * 1000),
        durationSeconds: minutes * 60,
        night,
      }).catch(() => null);
      if (!current) return;
      if (outcome?.ok) setFare(outcome.value);
      setError(outcome?.ok ? null : (outcome?.message ?? 'Le calcul ne répond pas. Vérifiez votre connexion.'));
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [asked]);

  const save = () =>
    startSave(async () => {
      if (!rule) return;
      const outcome = await saveFare(rule).catch(() => ({ ok: false as const, message: 'La console ne répond pas.' }));
      if (outcome.ok) toast(`Tarif ${KIND[kind].toLowerCase()} enregistré.`);
      else setError(outcome.message);
    });

  return (
    <section aria-labelledby={`tarif-${kind}`} className="bg-card grid grid-rows-[1fr_auto] overflow-hidden rounded-lg border lg:grid-cols-[1fr_17rem] lg:grid-rows-1 xl:grid-cols-1 xl:grid-rows-[1fr_auto] 2xl:grid-cols-[1fr_17rem] 2xl:grid-rows-1">
      <form
        className="p-5"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="flex items-center justify-between">
          <h2 id={`tarif-${kind}`} className="text-3xl">
            {KIND[kind]}
          </h2>
          <VehicleArt kind={kind} className="w-20" />
        </div>
        <div className="mt-3 divide-y">
          {FIELDS.map(({ key, label, hint, unit, max }) => {
            const bad = wrong?.key === key;
            return (
              <div key={key} className="grid grid-cols-[1fr_7.5rem] items-center gap-4 py-2.5">
                <label htmlFor={`${kind}-${key}`}>
                  <span className="block font-semibold">{label}</span>
                  <span id={`${kind}-${key}-aide`} className={cn('block text-sm', bad ? 'text-destructive' : 'text-muted-foreground')}>
                    {bad ? `Un nombre entier, ${max.toLocaleString('fr-FR')} au plus` : hint}
                  </span>
                </label>
                <div className="relative">
                  <Input
                    id={`${kind}-${key}`}
                    inputMode="numeric"
                    autoComplete="off"
                    value={text[key]}
                    aria-invalid={bad}
                    aria-describedby={`${kind}-${key}-aide`}
                    onChange={(event) => setText({ ...text, [key]: event.target.value.trim() })}
                    className="meter h-11 pr-8 text-right text-xl md:text-xl"
                  />
                  <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">{unit}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!changed || !rule || saving} className="h-11 px-5 font-semibold">
            {saving ? 'Un instant…' : 'Enregistrer'}
          </Button>
          {changed && (
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              onClick={() => setText(Object.fromEntries(FIELDS.map(({ key }) => [key, String(saved[key])])) as Record<Amount, string>)}
            >
              Remettre
            </Button>
          )}
          {!changed && <p className="text-muted-foreground text-sm">Changé le {shortDate(saved.updatedAt)}</p>}
        </div>
        {error && (
          <p role="alert" className="text-destructive mt-3 font-semibold">
            {error}
          </p>
        )}
      </form>
      <div className="bg-board [&>div]:h-full [&>div]:rounded-none" aria-live="polite">
        {fare ? (
          <Ticket fare={fare} title={changed ? 'Avec ce nouveau tarif' : 'Avec le tarif actuel'} note={`Jamais plus de ${fare.ceiling.toLocaleString('fr-FR')} F, même après un détour.`} />
        ) : (
          <div className="text-board-muted p-5">Calcul du prix…</div>
        )}
      </div>
    </section>
  );
}

function Slider({
  label,
  text,
  value,
  onChange,
  ...range
}: {
  label: string;
  text: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="font-semibold">{label}</span>
        <span className="meter text-2xl">{text}</span>
      </span>
      <input
        type="range"
        value={value}
        aria-valuetext={text}
        onChange={(event) => onChange(Number(event.target.value))}
        className="accent-foreground dark:accent-taxi h-8 w-full"
        {...range}
      />
    </label>
  );
}
