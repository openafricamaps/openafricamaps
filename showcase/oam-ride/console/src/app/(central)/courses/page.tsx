import type { AdminRideRow, Page } from '@contract';
import { Star } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty } from '@/components/empty';
import { Choice, SearchBox } from '@/components/filters';
import { RideLamp } from '@/components/lamp';
import { PageHead } from '@/components/page-head';
import { Pager } from '@/components/pager';
import { Tag } from '@/components/tag';
import { francs, isOpen, KIND, longDay, plural, STATUS, time } from '@/lib/format';
import { one, pageOf } from '@/lib/query';
import { read } from '@/server/api';

export const metadata: Metadata = { title: 'Courses' };

/** Le carnet : les courses se suivent, jour après jour, comme on les note. */
export default async function RidesPage({ searchParams }: PageProps<'/courses'>) {
  const params = await searchParams;
  const query = { q: one(params.q), status: one(params.status), kind: one(params.kind) };
  const page = pageOf(params.page);
  const rides = await read<Page<AdminRideRow> & { total: number }>('/admin/rides', { ...query, page });
  const days = Map.groupBy(rides.items, (ride) => longDay(ride.requestedAt));
  const filtered = Object.values(query).some(Boolean);

  return (
    <div className="p-5 lg:p-8">
      <PageHead title="Carnet de courses" lead={plural(rides.total, 'course')}>
        <SearchBox label="Chercher une course" placeholder="Code, nom, quartier" />
      </PageHead>
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Choice
          name="status"
          label="État"
          options={[
            { value: '', label: 'Toutes' },
            ...(['searching', 'assigned', 'arrived', 'in_progress', 'completed', 'cancelled', 'unserved'] as const).map(
              (value) => ({ value, label: STATUS[value] }),
            ),
          ]}
        />
        <Choice
          name="kind"
          label="Véhicule"
          options={[
            { value: '', label: 'Moto et taxi' },
            { value: 'moto', label: 'Moto' },
            { value: 'car', label: 'Taxi' },
          ]}
        />
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        {rides.items.length === 0 ? (
          filtered ? (
            <Empty title="Aucune course ne correspond">Changez l’état, ou cherchez un autre code, nom ou quartier.</Empty>
          ) : (
            <Empty title="Le carnet est vide">La première commande d’un client s’inscrira ici.</Empty>
          )
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[58rem] text-left">
              <thead className="text-muted-foreground text-sm">
                <tr className="[&>th]:px-5 [&>th]:py-3 [&>th]:font-semibold">
                  <th scope="col">Heure</th>
                  <th scope="col">Code</th>
                  <th scope="col">Trajet</th>
                  <th scope="col">Client et chauffeur</th>
                  <th scope="col">État</th>
                  <th scope="col" className="text-right">
                    Prix
                  </th>
                </tr>
              </thead>
              {[...days].map(([day, items]) => (
                <tbody key={day} className="border-t">
                  <tr>
                    <th scope="rowgroup" colSpan={6} className="bg-muted font-display px-5 py-1.5 text-lg font-semibold first-letter:uppercase">
                      {day}
                    </th>
                  </tr>
                  {items.map((ride) => (
                    <tr key={ride.id} className="hover:bg-accent relative border-t [&>td]:px-5 [&>td]:py-3 [&>td]:align-top">
                      <td className="meter text-lg">{time(ride.requestedAt)}</td>
                      <td>
                        <Link href={`/courses/${ride.id}`} className="meter text-lg underline-offset-4 after:absolute after:inset-0 hover:underline">
                          {ride.code}
                        </Link>
                      </td>
                      <td>
                        <span className="block font-semibold">{ride.to}</span>
                        <span className="text-muted-foreground block text-sm">
                          depuis {ride.from}, en {KIND[ride.kind].toLowerCase()}
                        </span>
                      </td>
                      <td>
                        <span className="block">{ride.client}</span>
                        <span className="text-muted-foreground block text-sm">{ride.driver ?? 'Aucun chauffeur'}</span>
                      </td>
                      <td>
                        <RideLamp status={ride.status} />
                        {ride.demo && <Tag className="ml-2 align-top">Démo</Tag>}
                      </td>
                      <td className="text-right">
                        <span className={ride.status === 'completed' ? 'meter text-xl' : 'meter text-muted-foreground text-xl'}>
                          {ride.status === 'completed' || isOpen(ride.status) ? francs(ride.amount) : '–'}
                        </span>
                        {ride.stars !== null && (
                          <span className="flex items-center justify-end gap-1 text-sm">
                            <Star className="size-3.5 fill-current" aria-hidden />
                            <span className="sr-only">Note :</span>
                            {ride.stars}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
        {(page > 1 || rides.next) && (
          <div className="border-t">
            <Pager path="/courses" query={query} page={page} more={rides.next !== null} total={`Page ${page}`} />
          </div>
        )}
      </div>
    </div>
  );
}
