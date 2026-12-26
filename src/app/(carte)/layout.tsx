import { carteMetadata, CarteShell } from '@/carte/CarteShell';

export { viewport } from '@/carte/CarteShell';
export const metadata = carteMetadata('en');

export default function CarteLayout({ children }: { children: React.ReactNode }) {
  return <CarteShell lang="en">{children}</CarteShell>;
}
