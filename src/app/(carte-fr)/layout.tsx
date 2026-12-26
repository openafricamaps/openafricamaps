import { carteMetadata, CarteShell } from '@/carte/CarteShell';

export { viewport } from '@/carte/CarteShell';
export const metadata = carteMetadata('fr');

export default function CarteLayout({ children }: { children: React.ReactNode }) {
  return <CarteShell lang="fr">{children}</CarteShell>;
}
