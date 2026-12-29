import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * Un motif de bogolan, le tissu teint à la boue du Mali : losanges, points et
 * croix. Il prend la couleur du texte ; l'opacité se règle à l'usage.
 */
export function Weave({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden className={cn('pointer-events-none absolute inset-0 size-full', className)}>
      <defs>
        <pattern id={id} width="56" height="56" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M28 6 50 28 28 50 6 28Z" />
            <path d="M28 17 39 28 28 39 17 28Z" />
            <path d="M0 -5V5M-5 0H5M56 -5V5M51 0H61M0 51V61M-5 56H5M56 51V61M51 56H61" />
          </g>
          <g fill="currentColor">
            <circle cx="28" cy="28" r="3" />
            <circle cx="9" cy="9" r="1.8" />
            <circle cx="47" cy="9" r="1.8" />
            <circle cx="9" cy="47" r="1.8" />
            <circle cx="47" cy="47" r="1.8" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

const HEM = ['terre', 'or', 'feuille', 'lagune', 'fleuve', 'nuit', 'hibiscus'] as const;

/** L'ourlet : une frise de triangles aux couleurs des rubriques. */
export function Hem({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden className={cn('block h-3 w-full', className)}>
      <defs>
        <pattern id={id} width={HEM.length * 24} height="12" patternUnits="userSpaceOnUse">
          {HEM.map((tone, i) => (
            <path key={tone} data-tone={tone} className="fill-tone" d={`M${i * 24} 12 ${i * 24 + 12} 1 ${i * 24 + 24} 12Z`} />
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="12" fill={`url(#${id})`} />
    </svg>
  );
}
