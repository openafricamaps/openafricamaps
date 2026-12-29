import { Check, Clock, Undo2, X } from 'lucide-react';
import { STATUS_NAMES, type ContributionStatus } from '@/domain/contribution';
import { cn } from '@/lib/utils';
import { Badge } from './badge';

const LOOK = {
  pending: { icon: Clock, tone: 'or' },
  accepted: { icon: Check, tone: 'feuille' },
  rejected: { icon: X, tone: 'hibiscus' },
  withdrawn: { icon: Undo2, tone: 'pierre' },
} as const;

/** L'état d'une contribution : un signe et un mot, jamais la couleur seule. */
export function StatusLabel({ status, className }: { status: ContributionStatus; className?: string }) {
  const { icon: Icon, tone } = LOOK[status];
  return (
    <Badge variant="outline" data-tone={tone} className={cn('border-tone-line bg-tone-wash text-tone', className)}>
      <Icon aria-hidden />
      {STATUS_NAMES[status]}
    </Badge>
  );
}
