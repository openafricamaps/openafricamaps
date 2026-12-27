import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Le numéro d'une annonce, sur sa plaque. */
export const Plate = ({ children, big = false, className }: { children: ReactNode; big?: boolean; className?: string }) => (
  <span
    className={cn(
      'plate inline-flex items-center justify-center font-bold whitespace-nowrap',
      big ? 'h-10 rounded-md px-4 text-lg' : 'h-7 rounded px-2.5 text-[0.8125rem]',
      className,
    )}
  >
    {/* Overpass pose ses chiffres un peu haut. */}
    <span className="translate-y-[0.08em]">{children}</span>
  </span>
);

const TONE = {
  plain: 'bg-sunk text-ink',
  olive: 'bg-olive-wash text-olive',
  banco: 'bg-banco-wash text-banco',
  stop: 'bg-stop-wash text-stop',
};
export const Tag = ({ tone = 'plain', children }: { tone?: keyof typeof TONE; children: ReactNode }) => (
  <span className={cn('inline-flex h-6 items-center rounded px-2 text-[0.8125rem] font-semibold whitespace-nowrap', TONE[tone])}>
    <span className="translate-y-[0.06em]">{children}</span>
  </span>
);

/** Une donnée inventée se dit, partout où elle se montre. */
export const DemoTag = ({ when }: { when: boolean }) => (when ? <Tag>Démo</Tag> : null);
