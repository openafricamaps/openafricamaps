import type { Order, OwnShop } from '@contract';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { now, read } from '@/server/api';
import { publicSettings } from '@/server/config';
import { Counter } from './counter';

export const metadata: Metadata = { title: 'Comptoir' };

export default async function CounterPage() {
  const { shop } = await read<{ shop: OwnShop | null }>('/merchant/shop');
  if (!shop) redirect('/commerce/etablissement');
  const orders = await read<Order[]>('/merchant/orders/live');
  return <Counter api={publicSettings().api} first={orders} now={await now()} prepMinutes={shop.prepMinutes} hasProducts={shop.products.length > 0} />;
}
