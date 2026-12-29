import { Map as MapIcon, Plus } from 'lucide-react';
import Link from 'next/link';
import { buttonStyles } from '@/components/ui/button-styles';
import { cn } from '@/lib/utils';
import { viewer } from '@/server/session';
import { AccountMenu } from './account-menu';
import { Mark } from './mark';
import { SearchBox } from './search-box';

const LINKS = [
  { href: '/carte', name: 'Carte' },
  { href: '/quartiers', name: 'Quartiers' },
];

const quiet = cn(buttonStyles({ look: 'quiet' }), 'px-3');

/** `search={false}` : sur l'accueil, où la recherche est au milieu de la page. */
export async function Header({ search = true, query }: { search?: boolean; query?: string }) {
  const person = await viewer();
  return (
    <header className="z-30 flex h-16 items-center gap-1 border-b bg-card px-4 sm:px-6">
      <Link href="/" aria-label="OAM-Places, accueil" className="mr-2 flex h-11 shrink-0 items-center gap-2.5 rounded-md">
        <Mark />
        <span className={cn('title whitespace-nowrap', search && 'max-sm:hidden')}>OAM-Places</span>
      </Link>
      {search && <SearchBox key={query} initial={query} className="max-w-md flex-1 sm:ml-3" />}
      <nav aria-label="Principale" className="ml-auto flex items-center">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className={cn(quiet, 'max-md:hidden')}>
            {link.name}
          </Link>
        ))}
        <Link href="/ajouter" className={cn(buttonStyles({ look: 'soft' }), 'mx-2 max-sm:hidden')}>
          <Plus aria-hidden />
          Ajouter un lieu
        </Link>
        {search && (
          <Link
            href="/carte"
            aria-label="Carte"
            className={cn(buttonStyles({ look: 'quiet', size: 'icon' }), 'md:hidden')}
          >
            <MapIcon aria-hidden />
          </Link>
        )}
        <AccountMenu viewer={person && { name: person.name, role: person.role }} />
      </nav>
    </header>
  );
}
