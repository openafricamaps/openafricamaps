import type { Motif, VehicleKind } from '@contract';
import { Bike, Car, Home, Truck } from 'lucide-react';
import { VEHICLE } from '@/lib/format';
import { cn } from '@/lib/utils';
import { MotifBasin } from '../basin';

/** Le départ : la cuvette du commerce. */
export const ShopMark = ({ motif, name }: { motif: Motif; name: string }) => (
  <span role="img" aria-label={`Départ : ${name}`} className="bg-card block rounded-full p-0.5">
    <MotifBasin motif={motif} size={40} />
  </span>
);

/** L'arrivée : une cuvette vide, la maison au milieu. */
export const DoorMark = () => (
  <span
    role="img"
    aria-label="Arrivée"
    className="border-rim bg-card text-rim grid size-9 place-items-center rounded-full border-[3px]"
  >
    <Home className="size-4" aria-hidden />
  </span>
);

const VEHICLE_ICON = { moto: Bike, tricycle: Truck, car: Car, truck: Truck };

export const CourierMark = ({ vehicle, name, busy = true }: { vehicle: VehicleKind; name: string; busy?: boolean }) => {
  const Icon = VEHICLE_ICON[vehicle];
  return (
    <span
      role="img"
      aria-label={`${name}, ${VEHICLE[vehicle].toLowerCase()}`}
      title={name}
      className={cn(
        'grid size-8 place-items-center rounded-full border-2',
        busy ? 'border-card bg-leaf text-leaf-foreground' : 'border-leaf bg-card text-leaf',
      )}
    >
      <Icon className="size-4" aria-hidden />
    </span>
  );
};
