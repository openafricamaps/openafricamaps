import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Une précision, pas un état : « Simulation », « Démonstration ». */
export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'border-input text-muted-foreground inline-flex h-5 items-center rounded-sm border px-1.5 text-xs font-semibold whitespace-nowrap',
        className,
      )}
    >
      {children}
    </span>
  );
}
