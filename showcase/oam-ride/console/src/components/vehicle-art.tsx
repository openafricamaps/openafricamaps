import type { VehicleKind } from '@contract';
import { cn } from '@/lib/utils';

const line = { stroke: 'var(--foreground)', strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** Moto-taxi ou taxi, vus de profil : les mêmes dessins que dans l'application. */
export function VehicleArt({ kind, className }: { kind: VehicleKind; className?: string }) {
  const ink = 'var(--foreground)';
  const paint = 'var(--taxi)';
  const glass = 'var(--card)';
  return (
    <svg viewBox="0 0 112 64" aria-hidden className={cn('w-20', className)}>
      {kind === 'car' ? (
        <>
          <rect x={46} y={3} width={20} height={9} rx={2.5} fill={paint} {...line} />
          <path
            d="M8 47v-9c0-4 3-7 7-8l16-3 10-12c2-2 4-3 7-3h20c3 0 6 1 8 4l9 12 14 3c4 1 6 4 6 8v8z"
            fill={paint}
            {...line}
          />
          <path d="M36 28l8-10c1-1 2-2 4-2h7v12z" fill={glass} {...line} />
          <path d="M61 16h7c2 0 4 1 5 3l6 9H61z" fill={glass} {...line} />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} x={36 + i * 7} y={i % 2 ? 37 : 33} width={7} height={4} fill={ink} />
          ))}
          {[29, 83].map((x) => (
            <g key={x}>
              <circle cx={x} cy={48} r={10} fill={ink} />
              <circle cx={x} cy={48} r={4} fill={glass} />
            </g>
          ))}
        </>
      ) : (
        <>
          <path d="M27 46L42 33h26l9 13" fill="none" {...line} strokeWidth={4} />
          <path d="M77 12l8 34" fill="none" {...line} strokeWidth={4} />
          <path d="M70 11h9" fill="none" {...line} strokeWidth={4} />
          <path d="M46 24c2-5 7-7 13-7h8c4 0 7 2 9 6l2 8c-10 4-22 4-31 1z" fill={paint} {...line} />
          <path d="M14 27c0-3 2-4 5-4h25c3 0 5 2 5 5v3H24c-6 0-10-1-10-4z" fill={ink} />
          <path d="M44 34h22l-3 12H48z" fill={ink} />
          <path d="M78 18h7l2 7h-7z" fill={paint} {...line} strokeWidth={2.5} />
          <path d="M18 44c3-6 10-9 17-7" fill="none" {...line} />
          {[27, 86].map((x) => (
            <g key={x}>
              <circle cx={x} cy={48} r={12} fill="none" stroke={ink} strokeWidth={5} />
              <circle cx={x} cy={48} r={2.5} fill={ink} />
            </g>
          ))}
        </>
      )}
    </svg>
  );
}
