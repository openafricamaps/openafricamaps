import {
  ArrowUp, CornerUpLeft, CornerUpRight, Flag, MoveUpLeft, MoveUpRight, RotateCw, Undo2, type LucideIcon,
} from 'lucide-react';
import type { RouteManeuver } from '@openafricamaps/sdk';

const TURNS: Record<string, LucideIcon> = {
  left: CornerUpLeft, 'sharp left': CornerUpLeft, 'slight left': MoveUpLeft,
  right: CornerUpRight, 'sharp right': CornerUpRight, 'slight right': MoveUpRight, uturn: Undo2,
};

export function ManeuverIcon({ maneuver, size = 22 }: { maneuver: Pick<RouteManeuver, 'type' | 'modifier'>; size?: number }) {
  const Icon =
    maneuver.type === 'arrive' ? Flag : maneuver.type === 'roundabout' ? RotateCw : (TURNS[maneuver.modifier ?? ''] ?? ArrowUp);
  return <Icon size={size} aria-hidden />;
}
