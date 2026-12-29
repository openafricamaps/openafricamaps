import { describeStatus, hoursStatus, localMoment, parseHours } from '@/domain/opening-hours';
import type { Place } from '@/domain/place';
import { cn } from '@/lib/utils';

/**
 * « Ouvert jusqu'à 18 h ». Rien quand les horaires sont inconnus, sauf avec
 * `showUnknown` : inconnu ne veut pas dire fermé.
 */
export function OpenStatus({
  place,
  timeZone,
  showUnknown,
  pill,
  className,
}: {
  place: Pick<Place, 'openingHours' | 'isOpenNow'>;
  timeZone: string;
  showUnknown?: boolean;
  /** Sur un fond coloré : en étiquette. */
  pill?: boolean;
  className?: string;
}) {
  const week = parseHours(place.openingHours);
  const now = new Date();
  const status = week && hoursStatus(week, now, timeZone);
  const open = status ? status.open : place.isOpenNow;
  if (open === null && !showUnknown) return null;
  const text = status
    ? describeStatus(status, localMoment(now, timeZone).day)
    : open === null
      ? 'Horaires inconnus'
      : open
        ? 'Ouvert maintenant'
        : 'Fermé maintenant';
  return (
    <span
      suppressHydrationWarning
      className={cn(
        'flex w-fit items-center gap-1.5 font-medium',
        open === null ? 'font-normal text-muted-foreground' : open ? 'text-open' : 'text-closed',
        pill && 'rounded-full bg-card px-3 py-1 text-sm shadow-xs',
        className,
      )}
    >
      {open !== null && <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />}
      {text}
    </span>
  );
}
