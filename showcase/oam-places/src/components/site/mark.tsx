import { cn } from '@/lib/utils';

/**
 * Le signe du guide : neuf points réservés à la teinture, comme sur un pagne
 * indigo. Celui du milieu est le lieu que l'on cherche.
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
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

/** Une bande de tissu teint à réserves, qui sépare la couverture du sommaire. */
export function DyeBand({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn('h-9 overflow-hidden bg-cover-deep text-cover-ink', className)}>
      <svg width="100%" height="36">
        <defs>
          <pattern id="reserves" width="72" height="36" patternUnits="userSpaceOnUse">
            <g fill="currentColor">
              <circle cx="9" cy="9" r="2" opacity=".55" />
              <circle cx="27" cy="9" r="2" opacity=".55" />
              <circle cx="9" cy="27" r="2" opacity=".55" />
              <circle cx="27" cy="27" r="2" opacity=".55" />
              <circle cx="18" cy="18" r="2" opacity=".9" />
            </g>
            <g fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="54" cy="18" r="11" strokeDasharray="1.6 3.1" opacity=".8" />
              <circle cx="54" cy="18" r="6" strokeDasharray="1.6 2.6" opacity=".6" />
            </g>
            <circle cx="54" cy="18" r="2.2" className="fill-millet" />
          </pattern>
        </defs>
        <rect width="100%" height="36" fill="url(#reserves)" />
      </svg>
    </div>
  );
}
