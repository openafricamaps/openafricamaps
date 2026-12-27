'use client';

import type { AdminRideRow, FleetDriver, Overview } from '@contract';
import type { OamMap } from '@openafricamaps/sdk/map';
import { ChevronRight, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Lamp, RideLamp } from '@/components/lamp';
import { At, CityMap, type MapSource } from '@/components/map/city-map';
import { VehicleTop } from '@/components/map/marks';
import { useFleet } from '@/components/map/use-fleet';
import { Plate } from '@/components/plate';
import { Tag } from '@/components/tag';
import { count, KIND, plural, STATUS, time } from '@/lib/format';
import { cn } from '@/lib/utils';

const BAMAKO = { latitude: 12.6392, longitude: -7.9956 };

/** Le poste du central : la ville en grand, et à côté ce qui demande un regard. */
export function Live({
  overview,
  fleet: first,
  rides,
  source,
  apiUrl,
}: {
  overview: Overview;
  fleet: FleetDriver[];
  rides: AdminRideRow[];
  source: MapSource;
  apiUrl: string;
}) {
  const router = useRouter();
  const { fleet, connected } = useFleet(apiUrl, first);
  const [chosen, setChosen] = useState<string | null>(null);
  const map = useRef<OamMap>(null);
  const busy = fleet.filter((driver) => driver.ride).length;

  // Les positions arrivent seules ; les courses et la recette se relisent quand
  // un état change, et toutes les vingt secondes pour les courses sans chauffeur.
  const moment = fleet.map((driver) => `${driver.id}${driver.ride?.id ?? ''}${driver.ride?.status ?? ''}`).join();
  const seen = useRef(moment);
  useEffect(() => {
    if (seen.current !== moment) router.refresh();
    seen.current = moment;
  }, [moment, router]);
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && router.refresh(), 20_000);
    return () => clearInterval(timer);
  }, [router]);

  const show = (driver: FleetDriver) => {
    setChosen(driver.id);
    void map.current?.moveTo(driver.position, { zoom: 15 });
  };

  return (
    <div className="flex flex-1 flex-col xl:h-dvh xl:flex-row">
      <h1 className="sr-only">En direct</h1>
      <div className="flex min-h-[70dvh] flex-1 flex-col xl:min-h-0">
        <dl className="bg-board text-board-foreground lg:border-board-line grid grid-cols-2 gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-3 lg:border-l xl:flex xl:gap-x-10">
          <Meter label="Libres" value={fleet.length - busy} lit />
          <Meter label="Avec un client" value={busy} />
          <Meter label="En recherche" value={overview.now.searching} calling={overview.now.searching > 0} />
          <Meter label="Terminées aujourd’hui" value={overview.today.completed} of={overview.today.rides} />
          <Meter label="Payé aux chauffeurs aujourd’hui" value={overview.today.revenue} unit="FCFA" />
        </dl>
        <CityMap
          ref={map}
          source={source}
          center={BAMAKO}
          zoom={12.2}
          label="Carte des chauffeurs allumés"
          className="flex-1"
        >
          {fleet.map((driver) => (
            <At key={driver.id} point={driver.position} above={chosen === driver.id}>
              <DriverMark driver={driver} chosen={chosen === driver.id} onChoose={() => show(driver)} />
            </At>
          ))}
        </CityMap>
      </div>

      <aside className="bg-card flex w-full shrink-0 flex-col border-l xl:w-[23rem] xl:overflow-y-auto">
        {!connected && (
          <p role="status" className="bg-destructive-soft text-destructive flex items-center gap-2 px-5 py-3 text-sm font-semibold">
            <WifiOff className="size-4 shrink-0" aria-hidden />
            Le temps réel est coupé. Les positions datent ; reconnexion en cours.
          </p>
        )}
        {overview.now.pendingDrivers > 0 && (
          <Link
            href="/chauffeurs?review=pending"
            className="bg-taxi text-board flex items-center justify-between gap-3 px-5 py-3.5 font-semibold hover:underline"
          >
            {plural(overview.now.pendingDrivers, 'dossier')} de chauffeur à valider
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        )}

        <section aria-labelledby="courses" className="px-5 pt-5">
          <h2 id="courses" className="text-2xl">
            Courses en cours
          </h2>
          {rides.length === 0 ? (
            <p className="text-muted-foreground mt-2">Aucune pour le moment. La prochaine commande s’affichera ici.</p>
          ) : (
            <ul className="mt-2 divide-y">
              {rides.map((ride) => (
                <li key={ride.id}>
                  <Link href={`/courses/${ride.id}`} className="hover:bg-accent -mx-2 block rounded-md px-2 py-3">
                    <span className="flex items-center justify-between gap-2">
                      <span className="meter text-lg">{ride.code}</span>
                      <RideLamp status={ride.status} />
                    </span>
                    <span className="mt-1 block font-semibold">
                      {ride.from} <span className="text-muted-foreground">vers</span> {ride.to}
                    </span>
                    <span className="text-muted-foreground block text-sm">
                      {ride.client}
                      {ride.driver && ` avec ${ride.driver}`}, à {time(ride.requestedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="allumes" className="px-5 py-5">
          <h2 id="allumes" className="text-2xl">
            Lumignons allumés
          </h2>
          {fleet.length === 0 ? (
            <p className="text-muted-foreground mt-2">
              Tous les chauffeurs sont éteints. Ils apparaissent dès qu’ils se mettent en service.
            </p>
          ) : (
            <ul className="mt-2 divide-y">
              {fleet.map((driver) => (
                <li key={driver.id}>
                  <button
                    type="button"
                    onClick={() => show(driver)}
                    aria-pressed={chosen === driver.id}
                    className={cn(
                      'hover:bg-accent -mx-2 grid w-[calc(100%+1rem)] grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 rounded-md px-2 py-2.5 text-left',
                      chosen === driver.id && 'bg-accent',
                    )}
                  >
                    <span className="truncate font-semibold">{driver.name}</span>
                    <Lamp state={driver.ride ? 'off' : 'on'}>{driver.ride ? 'Occupé' : 'Libre'}</Lamp>
                    <span className="flex items-center gap-2 text-sm">
                      <Plate className="h-6 text-sm">{driver.plate}</Plate>
                      {driver.simulated && <Tag>Simulation</Tag>}
                    </span>
                    <span className="text-muted-foreground text-right text-sm">{KIND[driver.kind]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

function Meter({
  label,
  value,
  of,
  unit,
  lit = false,
  calling = false,
}: {
  label: string;
  value: number;
  of?: number;
  unit?: string;
  lit?: boolean;
  calling?: boolean;
}) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-board-muted text-sm">{label}</dt>
      <dd className={cn('meter text-4xl leading-none', (lit || calling) && 'text-taxi', calling && 'calling')}>
        {count(value)}
        {of !== undefined && <span className="text-board-muted text-xl"> sur {count(of)}</span>}
        {unit && <span className="text-board-muted text-xl"> {unit}</span>}
      </dd>
    </div>
  );
}

function DriverMark({ driver, chosen, onChoose }: { driver: FleetDriver; chosen: boolean; onChoose: () => void }) {
  const state = driver.ride ? STATUS[driver.ride.status] : 'libre';
  return (
    <button
      type="button"
      onClick={onChoose}
      aria-label={`${driver.name}, ${driver.plate}, ${state}`}
      className="group pointer-events-auto relative grid size-11 place-items-center rounded-full"
    >
      <span className={cn('bg-taxi absolute inset-0 rounded-full', driver.ride ? 'opacity-0' : 'opacity-30')} />
      <span style={{ transform: `rotate(${driver.position.heading ?? 0}deg)` }}>
        <VehicleTop kind={driver.kind} busy={driver.ride !== null} />
      </span>
      <span
        className={cn(
          'bg-board text-board-foreground pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-md px-2.5 py-1.5 text-left text-sm whitespace-nowrap',
          chosen ? 'block' : 'hidden group-hover:block group-focus-visible:block',
        )}
      >
        <span className="block font-semibold">{driver.name}</span>
        <span className="text-board-muted block">
          {driver.plate} · {state}
          {driver.simulated && ' · simulation'}
        </span>
      </span>
    </button>
  );
}
