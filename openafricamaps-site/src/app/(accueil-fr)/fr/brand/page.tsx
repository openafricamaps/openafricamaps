import { BrandPage, brandMetadata } from '@/marque/BrandPage';

export const metadata = brandMetadata('fr');

export default function Page() {
  return <BrandPage lang="fr" />;
}
