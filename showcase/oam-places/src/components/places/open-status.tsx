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
  className,
}: {
  place: Pick<Place, 'openingHours' | 'isOpenNow'>;
  timeZone: string;
  showUnknown?: boolean;
  className?: string;
}) {
  const week = parseHours(place.openingHours);
  if (week) {
    const now = new Date();
    const status = hoursStatus(week, now, timeZone);
    return (
      <span
        suppressHydrationWarning
        className={cn('font-semibold', status.open ? 'text-open' : 'text-closed', className)}
      >
        {describeStatus(status, localMoment(now, timeZone).day)}
      </span>
    );
  }
  if (place.isOpenNow !== null) {
    return (
      <span className={cn('font-semibold', place.isOpenNow ? 'text-open' : 'text-closed', className)}>
        {place.isOpenNow ? 'Ouvert maintenant' : 'Fermé maintenant'}
      </span>
    );
  }
  return showUnknown ? <span className={cn('text-muted-foreground', className)}>Horaires inconnus</span> : null;
}
