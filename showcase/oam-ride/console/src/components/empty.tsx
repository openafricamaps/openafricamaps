import type { ReactNode } from 'react';

/** Rien à montrer : on dit pourquoi, et quoi faire. */
export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 px-6 py-12">
      <span className="text-foreground/25 checker mb-2 w-24" />
      <p className="font-display text-2xl font-bold">{title}</p>
      <p className="text-muted-foreground max-w-prose">{children}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
