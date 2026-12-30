import { MapInEnglish } from '@/carte/MapApplication';

/** The map belongs to every screen: it stays in place when the address changes. */
export default function MapLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MapInEnglish />
      {children}
    </>
  );
}
