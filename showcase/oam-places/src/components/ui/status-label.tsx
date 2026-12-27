import { Check, Clock, Undo2, X } from 'lucide-react';
import { STATUS_NAMES, type ContributionStatus } from '@/domain/contribution';
import { cn } from '@/lib/utils';

const LOOK = {
  pending: { icon: Clock, tone: 'text-foreground' },
  accepted: { icon: Check, tone: 'text-open' },
  rejected: { icon: X, tone: 'text-closed' },
  withdrawn: { icon: Undo2, tone: 'text-muted-foreground' },
} as const;

/** L'état d'une contribution : un signe et un mot, jamais la couleur seule. */
export function StatusLabel({ status, className }: { status: ContributionStatus; className?: string }) {
  const { icon: Icon, tone } = LOOK[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-semibold whitespace-nowrap', tone, className)}>
      <Icon aria-hidden className="size-4" />
      {STATUS_NAMES[status]}
    </span>
  );
}
