'use client';

import type { Motif } from '@contract';
import { RadioGroup } from 'radix-ui';
import { MOTIFS } from '@/lib/motifs';

/** Le choix d'une illustration. Les flèches du clavier passent de l'une à l'autre. */
export function MotifPicker({ value, onChange, label }: { value: Motif; onChange: (motif: Motif) => void; label: string }) {
  return (
    <RadioGroup.Root value={value} onValueChange={(next) => onChange(next as Motif)} aria-label={label} className="flex flex-wrap gap-1.5">
      {(Object.keys(MOTIFS) as Motif[]).map((motif) => (
        <RadioGroup.Item
          key={motif}
          value={motif}
          aria-label={MOTIFS[motif]}
          title={MOTIFS[motif]}
          className="data-[state=checked]:ring-primary focus-visible:ring-ring cursor-pointer rounded-full p-0.5 opacity-75 ring-2 ring-transparent outline-none hover:opacity-100 data-[state=checked]:opacity-100"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/motifs/${motif}.svg`} alt="" width={46} height={46} loading="lazy" />
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
