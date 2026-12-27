import type { AdminCourier, Order } from '@contract';
import type { Metadata } from 'next';
import { now, read } from '@/server/api';
import { publicSettings } from '@/server/config';
import { LiveBoard } from './live-board';

export const metadata: Metadata = { title: 'En direct' };

export default async function LivePage() {
  const [orders, couriers] = await Promise.all([
    read<Order[]>('/admin/orders/live'),
    read<AdminCourier[]>('/admin/couriers', { review: 'approved' }),
  ]);
  const { api, oam } = publicSettings();
  return <LiveBoard api={api} source={oam} first={orders} couriers={couriers} now={await now()} />;
}
