import { cn } from '@/lib/utils';

/**
 * Le signe du guide : neuf points réservés à la teinture, comme sur un pagne
 * indigo. Celui du milieu est le lieu que l'on cherche.
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-7 rounded-md bg-brand p-1 text-white', className)}>
      {[6, 16, 26].flatMap((y) =>
        [6, 16, 26].map((x) => (
          <circle
            key={`${x}-${y}`}
            cx={x}
            cy={y}
            r={x === 16 && y === 16 ? 5.6 : 2.5}
            className={x === 16 && y === 16 ? 'fill-millet' : 'fill-current'}
          />
        )),
      )}
    </svg>
  );
}
