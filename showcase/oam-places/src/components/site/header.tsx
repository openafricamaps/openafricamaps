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

/**
 * `cover` : posé sur la couverture indigo, sans recherche puisqu'elle est
 * dessous. `plain` : sur les autres pages.
 */
export async function Header({ tone = 'plain', query }: { tone?: 'cover' | 'plain'; query?: string }) {
  const person = await viewer();
  const cover = tone === 'cover';
  const onCover = cover && 'text-cover-ink hover:bg-cover-line/60 hover:text-white';
  return (
    <header
      className={cn(
        'z-30 flex h-16 items-center gap-1 px-4 sm:px-6',
        cover ? 'text-cover-ink' : 'border-b bg-background',
      )}
    >
      <Link
        href="/"
        aria-label="OAM-Places, accueil"
        className="mr-2 flex h-11 shrink-0 items-center gap-2.5 rounded-md"
      >
        <Mark className={cn('size-8', !cover && 'rounded-[6px] bg-cover p-1 text-cover-ink')} />
        <span className={cn('title text-xl whitespace-nowrap', !cover && 'max-sm:hidden')}>OAM-Places</span>
      </Link>
      {!cover && <SearchBox key={query} initial={query} className="max-w-md flex-1 sm:ml-3" />}
      <nav aria-label="Principale" className="ml-auto flex items-center">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={cn(buttonStyles({ look: 'quiet' }), 'px-3.5 max-md:hidden', onCover)}
          >
            {link.name}
          </Link>
        ))}
        <Link href="/ajouter" className={cn(buttonStyles({ look: 'quiet' }), 'px-3.5 max-sm:hidden', onCover)}>
          <Plus aria-hidden />
          Ajouter un lieu
        </Link>
        {!cover && (
          <Link
            href="/carte"
            aria-label="Carte"
            className={cn(buttonStyles({ look: 'quiet', size: 'icon' }), 'md:hidden')}
          >
            <MapIcon aria-hidden />
          </Link>
        )}
        <AccountMenu
          viewer={person && { name: person.name, role: person.role }}
          className={cn(onCover)}
        />
      </nav>
    </header>
  );
}
