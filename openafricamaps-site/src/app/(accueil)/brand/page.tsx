import { BrandPage, brandMetadata } from '@/marque/BrandPage';

export const metadata = brandMetadata('en');

export default function Page() {
  return <BrandPage lang="en" />;
}
