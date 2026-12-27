import type { AdminDriver, VehicleKind } from '@contract';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty } from '@/components/empty';
import { Choice, SearchBox } from '@/components/filters';
import { PageHead } from '@/components/page-head';
import { VehicleArt } from '@/components/vehicle-art';
import { plural, REVIEW } from '@/lib/format';
import { among, one } from '@/lib/query';
import { cn } from '@/lib/utils';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Véhicules' };

const PARKS: { kind: VehicleKind; title: string }[] = [
  { kind: 'moto', title: 'Motos' },
  { kind: 'car', title: 'Taxis' },
];

/** Le parc : on y reconnaît un véhicule à sa plaque, comme au bord de la route. */
export default async function VehiclesPage({ searchParams }: PageProps<'/vehicules'>) {
  const params = await searchParams;
  const kind = among(params.kind, ['moto', 'car'] as const);
  const drivers = await read<AdminDriver[]>('/admin/drivers', { q: one(params.q) });
  const parks = PARKS.filter((park) => !kind || park.kind === kind)
    .map((park) => ({ ...park, drivers: drivers.filter((driver) => driver.vehicle.kind === park.kind) }))
    .filter((park) => park.drivers.length > 0);

  return (
    <div className="p-5 lg:p-8">
      <PageHead title="Le parc" lead={plural(parks.reduce((sum, park) => sum + park.drivers.length, 0), 'véhicule')}>
        <SearchBox label="Chercher un véhicule" placeholder="Plaque, nom du chauffeur" />
      </PageHead>
      <Choice
        name="kind"
        label="Véhicule"
        options={[
          { value: '', label: 'Moto et taxi' },
          { value: 'moto', label: 'Moto' },
          { value: 'car', label: 'Taxi' },
        ]}
      />
      {parks.length === 0 && (
        <div className="bg-card mt-5 rounded-lg border">
          <Empty title="Aucun véhicule ne correspond">Cherchez une autre plaque, ou affichez les motos et les taxis.</Empty>
        </div>
      )}
      {parks.map((park) => (
        <section key={park.kind} aria-labelledby={park.kind} className="mt-6">
          <h2 id={park.kind} className="mb-3 text-2xl">
            {park.title}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {park.drivers.map((driver) => {
              const working = driver.review === 'approved';
              return (
                <li key={driver.id} className="bg-card hover:border-foreground relative flex items-center gap-4 rounded-lg border p-4">
                  <VehicleArt kind={park.kind} className={cn('w-20 shrink-0', !working && 'opacity-45 grayscale')} />
                  <div className="min-w-0">
                    <Link
                      href={`/chauffeurs/${driver.id}`}
                      className="meter block text-2xl leading-tight after:absolute after:inset-0"
                    >
                      {driver.vehicle.plate}
                    </Link>
                    <p className="truncate font-semibold">
                      {driver.vehicle.model}, {driver.vehicle.color.toLowerCase()}
                    </p>
                    <p className="text-muted-foreground truncate text-sm">
                      {driver.name}, {working ? (driver.online ? 'allumé' : 'éteint') : REVIEW[driver.review].toLowerCase()}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
