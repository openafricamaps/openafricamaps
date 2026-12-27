import { Skeleton } from '@/components/ui/skeleton';
import { Enamel } from './page';

/** L'ombre d'une page pendant sa lecture, aux mêmes places que la vraie. */
export function PageSkeleton({ shape }: { shape: 'table' | 'counter' | 'figures' | 'cards' | 'map' }) {
  return (
    <div className="grid gap-5" role="status">
      <span className="sr-only">Lecture en cours</span>
      {shape !== 'counter' && shape !== 'map' && <Skeleton className="h-8 w-44" />}
      {shape === 'table' && (
        <Enamel className="grid gap-px overflow-hidden">
          {Array.from({ length: 9 }, (_, row) => (
            <div key={row} className="flex items-center gap-6 border-b px-5 py-4 last:border-b-0">
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </Enamel>
      )}
      {shape === 'counter' && (
        <div className="grid gap-5 lg:grid-cols-3">
          {[340, 300, 260].map((height) => (
            <div key={height} className="grid content-start gap-3">
              <Skeleton className="h-7 w-36" />
              <Skeleton className="w-full rounded-xl" style={{ height }} />
            </div>
          ))}
        </div>
      )}
      {shape === 'figures' && (
        <>
          <Skeleton className="h-[120px] w-full rounded-xl" />
          <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
            <Skeleton className="h-[340px] rounded-xl" />
            <Skeleton className="h-[340px] rounded-xl" />
          </div>
        </>
      )}
      {shape === 'cards' && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, card) => (
            <Skeleton key={card} className="h-[116px] rounded-xl" />
          ))}
        </div>
      )}
      {shape === 'map' && (
        <div className="grid gap-5 lg:grid-cols-[430px_1fr]">
          <Skeleton className="h-[70dvh] rounded-xl max-lg:order-last" />
          <Skeleton className="h-[70dvh] rounded-xl max-lg:h-[52dvh]" />
        </div>
      )}
    </div>
  );
}
