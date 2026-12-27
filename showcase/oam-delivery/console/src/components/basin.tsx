import type { Motif } from '@contract';
import type { ReactNode } from 'react';
import { MOTIFS } from '@/lib/motifs';
import { cn } from '@/lib/utils';

/** L'illustration d'un produit dans sa cuvette, ou sa photo, sous le même bord. */
export function MotifBasin({
  motif,
  photo,
  size,
  className,
}: {
  motif: Motif;
  photo?: string | null;
  size: number;
  className?: string;
}) {
  if (photo) {
    return (
      <span
        className={cn('bg-rim block shrink-0 rounded-full p-[4%]', className)}
        style={{ width: size, height: size }}
      >
        {/* La photo vient de l'API, déjà réduite et recompressée. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="" className="border-card size-full rounded-full border-2 object-cover" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/motifs/${motif}.svg`}
      width={size}
      height={size}
      alt=""
      title={MOTIFS[motif]}
      className={cn('shrink-0', className)}
    />
  );
}

/**
 * Une cuvette vue de dessus dont le bord se remplit : la préparation d'une
 * commande, le temps qui reste.
 */
export function RimProgress({
  share,
  size,
  tone = 'rim',
  label,
  children,
}: {
  /** De 0 à 1. */
  share: number;
  size: number;
  tone?: 'rim' | 'leaf' | 'clay';
  label: string;
  children?: ReactNode;
}) {
  const radius = 44;
  const around = 2 * Math.PI * radius;
  const color = { rim: 'stroke-rim', leaf: 'stroke-leaf', clay: 'stroke-clay' }[tone];
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(Math.min(1, Math.max(0, share)) * 100)}
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={50} cy={50} r={radius} className="stroke-muted fill-card" strokeWidth={9} />
        <circle
          cx={50}
          cy={50}
          r={radius}
          className={cn('fill-none transition-[stroke-dashoffset] duration-700', color)}
          strokeWidth={9}
          strokeLinecap={share > 0.01 ? 'round' : 'butt'}
          strokeDasharray={around}
          strokeDashoffset={around * (1 - Math.min(1, Math.max(0, share)))}
        />
        <circle cx={50} cy={50} r={35} className="stroke-line fill-none opacity-50" strokeWidth={1.2} />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}
