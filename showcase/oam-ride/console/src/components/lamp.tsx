import type { RideStatus } from '@contract';
import { STATUS } from '@/lib/format';
import { cn } from '@/lib/utils';

export type LampState = 'on' | 'off' | 'calling' | 'out';

/**
 * Le lumignon du toit dit l'état : allumé, le taxi est libre ou la course a
 * abouti ; encre, il est pris ; il clignote quand quelqu'un attend une réponse.
 * Le mot est toujours écrit : la couleur ne porte rien toute seule.
 */
export function Lamp({ state, children, className }: { state: LampState; children: string; className?: string }) {
  return (
    <span
      className={cn(
        'font-display inline-flex h-6 items-center rounded-t-md rounded-b-[2px] border-b-2 px-2 text-sm leading-none font-semibold tracking-wide whitespace-nowrap uppercase',
        state === 'on' && 'border-board bg-taxi text-board',
        state === 'calling' && 'calling border-board bg-taxi text-board',
        state === 'off' && 'border-taxi bg-board text-taxi',
        state === 'out' && 'border-border bg-muted text-muted-foreground',
        className,
      )}
    >
      {children}
    </span>
  );
}

const LAMPS: Record<RideStatus, LampState> = {
  searching: 'calling',
  assigned: 'off',
  arrived: 'off',
  in_progress: 'off',
  completed: 'on',
  cancelled: 'out',
  unserved: 'out',
};

export const RideLamp = ({ status }: { status: RideStatus }) => <Lamp state={LAMPS[status]}>{STATUS[status]}</Lamp>;
