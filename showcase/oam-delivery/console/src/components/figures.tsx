import type { ReactNode } from 'react';

/** Les chiffres du haut, sur une seule plaque : ils se comparent entre eux. */
export function Figures({ items }: { items: { label: string; value: string; note?: ReactNode }[] }) {
  return (
    <dl className="bg-card grid grid-cols-2 gap-x-6 gap-y-5 rounded-xl px-6 py-5 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none lg:divide-x lg:[&>div:not(:first-child)]:pl-6">
      {items.map(({ label, value, note }) => (
        <div key={label}>
          <dt className="text-muted-foreground text-[13px] font-semibold">{label}</dt>
          <dd className="code mt-2 text-[2rem]">{value}</dd>
          {note && <dd className="text-muted-foreground mt-1.5 text-[13px]">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
