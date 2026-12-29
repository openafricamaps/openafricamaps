import Link from 'next/link';
import { city } from '@/lib/env';
import { formatDate } from '@/lib/format';
import { Mark } from './mark';
import { Hem } from './weave';

export function Footer({ indexedAt }: { indexedAt?: Date | null }) {
  const { name, timeZone } = city();
  return (
    <footer className="mt-20">
      <Hem />
      <div className="border-t bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:px-6 md:grid-cols-[1fr_auto_auto] md:gap-16">
        <div className="max-w-[46ch] text-muted-foreground">
          <Mark className="mb-4" />
          <p>
            Lieux et carte : données © les contributeurs d’
            <a href="https://www.openstreetmap.org/copyright" className="link">
              OpenStreetMap
            </a>
            , servies par OpenAfricaMaps, et complétées par les habitants de {name}.
            {indexedAt && ` Comptées le ${formatDate(indexedAt, timeZone)}.`}
          </p>
        </div>
        <ul className="flex flex-col gap-1">
          <li>
            <Link href="/carte" className="inline-block py-1.5 hover:underline">
              Carte
            </Link>
          </li>
          <li>
            <Link href="/quartiers" className="inline-block py-1.5 hover:underline">
              Index des quartiers
            </Link>
          </li>
          <li>
            <Link href="/a-propos" className="inline-block py-1.5 hover:underline">
              À propos du guide
            </Link>
          </li>
        </ul>
        <ul className="flex flex-col gap-1">
          <li>
            <Link href="/ajouter" className="inline-block py-1.5 hover:underline">
              Ajouter un lieu
            </Link>
          </li>
          <li>
            <Link href="/mes-contributions" className="inline-block py-1.5 hover:underline">
              Mes contributions
            </Link>
          </li>
        </ul>
      </div>
      </div>
    </footer>
  );
}
