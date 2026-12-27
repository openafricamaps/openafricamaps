import { useEffect, useRef, useState } from 'react';
import { useTheme } from '@/design/theme';
import { metersBetween, turn } from '@/lib/geo';
import type { MapVehicle } from './types';

/**
 * Une position arrive toutes les secondes ou deux. Entre deux, le véhicule
 * roule au lieu de sauter. Un saut de plus de 400 m reste un saut.
 */
export function useGlide(vehicle: MapVehicle | null | undefined, durationMs = 1_100): MapVehicle | null {
  const { still } = useTheme();
  const [shown, setShown] = useState<MapVehicle | null>(vehicle ?? null);
  const from = useRef<MapVehicle | null>(null);
  const latest = useRef<MapVehicle | null>(null);

  const { point, heading, kind } = vehicle ?? { point: null, heading: null, kind: null };
  useEffect(() => {
    if (!point || !kind) {
      latest.current = null;
      return undefined;
    }
    from.current = latest.current;
    const start = from.current;
    const goal: MapVehicle = { point, heading: heading ?? start?.heading ?? null, kind };
    if (!start || still || metersBetween(start.point, point) > 400) {
      latest.current = goal;
      const jump = setTimeout(() => setShown(goal), 0);
      return () => clearTimeout(jump);
    }
    const began = Date.now();
    // 20 images par seconde : assez pour l'œil, et la batterie dure.
    const timer = setInterval(() => {
      const t = Math.min(1, (Date.now() - began) / durationMs);
      const next: MapVehicle =
        t === 1
          ? goal
          : {
              kind,
              point: {
                latitude: start.point.latitude + (point.latitude - start.point.latitude) * t,
                longitude: start.point.longitude + (point.longitude - start.point.longitude) * t,
              },
              heading:
                goal.heading === null || start.heading === null
                  ? goal.heading
                  : turn(start.heading, goal.heading) * Math.min(1, t * 2) + start.heading * (1 - Math.min(1, t * 2)),
            };
      latest.current = next;
      setShown(next);
      if (t === 1) clearInterval(timer);
    }, 50);
    return () => clearInterval(timer);
    // Le point change d'objet à chaque rendu ; ses valeurs seules comptent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [point?.latitude, point?.longitude, heading, kind, still, durationMs]);

  return vehicle ? shown : null;
}
