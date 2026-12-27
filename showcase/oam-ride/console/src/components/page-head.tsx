import type { ReactNode } from 'react';

export function PageHead({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-4xl leading-none">{title}</h1>
        {lead && <p className="text-muted-foreground mt-2">{lead}</p>}
      </div>
      {children}
    </header>
  );
}
