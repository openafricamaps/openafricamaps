import type { AdminRideRow, FleetDriver, Overview, Page, RideStatus } from '@contract';
import type { Metadata } from 'next';
import { read } from '@/server/api';
import { config } from '@/server/config';
import { mapSource } from '@/server/map-source';
import { Live } from './live';

export const metadata: Metadata = { title: 'En direct' };

const OPEN: RideStatus[] = ['searching', 'assigned', 'arrived', 'in_progress'];

export default async function LivePage() {
  const [overview, fleet, ...pages] = await Promise.all([
    read<Overview>('/admin/overview'),
    read<FleetDriver[]>('/admin/fleet'),
    ...OPEN.map((status) => read<Page<AdminRideRow>>('/admin/rides', { status })),
  ]);
  return (
    <Live
      overview={overview}
      fleet={fleet}
      rides={pages.flatMap((page) => page.items)}
      source={mapSource()}
      apiUrl={config().API_PUBLIC_URL}
    />
  );
}
