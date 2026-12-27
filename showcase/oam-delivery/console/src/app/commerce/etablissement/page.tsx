import type { OwnShop } from '@contract';
import type { Metadata } from 'next';
import { PageHead } from '@/components/page';
import { me, read } from '@/server/api';
import { publicSettings } from '@/server/config';
import { ShopForm } from './form';

export const metadata: Metadata = { title: 'Établissement' };

export default async function ShopPage() {
  const [{ shop }, user] = await Promise.all([read<{ shop: OwnShop | null }>('/merchant/shop'), me()]);
  return (
    <>
      <PageHead
        title={shop ? 'Établissement' : 'Décrivez votre commerce'}
        note={shop ? undefined : 'L’équipe le vérifie ensuite. Vos clients le verront une fois validé.'}
      />
      <ShopForm shop={shop} phone={user.phone} source={publicSettings().oam} />
    </>
  );
}
