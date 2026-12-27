import { redirect } from 'next/navigation';
import { me } from '@/server/api';

/** Chacun dans son espace. */
export default async function Home() {
  const { role } = await me();
  redirect(role === 'admin' ? '/admin' : '/commerce');
}
