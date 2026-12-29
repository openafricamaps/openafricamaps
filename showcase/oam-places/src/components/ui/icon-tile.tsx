import type { ReactNode } from 'react';
import type { Tone } from '@/domain/tones';
import { cn } from '@/lib/utils';

/** Une icône sur un carré de couleur, pour un titre ou un chiffre. */
export function IconTile({ tone = 'fleuve', className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      data-tone={tone}
      className={cn('grid size-9 shrink-0 place-items-center rounded-lg bg-tone-wash text-tone [&_svg]:size-4.5', className)}
    >
      {children}
    </span>
  );
}
