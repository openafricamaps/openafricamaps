import type { OrderStatus, Review } from '@contract';
import { Check, CircleDashed, CookingPot, Hourglass, Navigation, PackageCheck, Undo2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { REVIEW, STATUS } from '@/lib/format';
import { cn } from '@/lib/utils';

type Tone = 'plain' | 'rim' | 'leaf' | 'clay' | 'bad';
const TONES: Record<Tone, string> = {
  plain: 'bg-muted text-muted-foreground',
  rim: 'bg-accent text-accent-foreground',
  leaf: 'bg-leaf-soft text-leaf',
  clay: 'bg-clay-soft text-clay',
  bad: 'bg-destructive-soft text-destructive',
};

export function Tag({ tone = 'plain', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3.5',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const STATUS_LOOK: Record<OrderStatus, { tone: Tone; icon: typeof Check }> = {
  placed: { tone: 'clay', icon: Hourglass },
  preparing: { tone: 'rim', icon: CookingPot },
  ready: { tone: 'leaf', icon: PackageCheck },
  on_the_way: { tone: 'rim', icon: Navigation },
  delivered: { tone: 'leaf', icon: Check },
  refused: { tone: 'bad', icon: X },
  cancelled: { tone: 'plain', icon: X },
  returned: { tone: 'bad', icon: Undo2 },
};

export function StatusTag({ status }: { status: OrderStatus }) {
  const { tone, icon: Icon } = STATUS_LOOK[status];
  return (
    <Tag tone={tone}>
      <Icon aria-hidden />
      {STATUS[status]}
    </Tag>
  );
}

export function ReviewTag({ review }: { review: Review }) {
  const Icon = { pending: CircleDashed, approved: Check, refused: X }[review];
  return (
    <Tag tone={{ pending: 'clay', approved: 'leaf', refused: 'bad' }[review] as Tone}>
      <Icon aria-hidden />
      {REVIEW[review]}
    </Tag>
  );
}

/** Une donnée inventée le dit toujours. */
export const DemoTag = ({ simulated = false }: { simulated?: boolean }) => (
  <span className="border-input text-muted-foreground inline-flex h-5 items-center rounded-full border border-dashed px-2 text-[11px] font-semibold">
    {simulated ? 'Simulation' : 'Démo'}
  </span>
);
