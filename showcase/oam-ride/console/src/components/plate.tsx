import { cn } from '@/lib/utils';

/** La plaque : c'est elle que l'on cherche des yeux, dans la rue comme ici. */
export function Plate({ children, className }: { children: string; className?: string }) {
  return (
    <span
      className={cn(
        'meter inline-flex h-7 items-center rounded-sm border-2 border-current px-2 text-[15px] leading-none tracking-wide whitespace-nowrap',
        className,
      )}
    >
      {children}
    </span>
  );
}
