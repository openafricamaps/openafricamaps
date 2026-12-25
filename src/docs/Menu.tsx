'use client';

import { ChevronDown, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import type { MENU } from './pages';

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function Menu({ menu }: { menu: typeof MENU }) {
  const path = usePathname();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  // On a slow connection, someone may type before the page is ready: keep those letters.
  useEffect(() => { if (field.current?.value) setText(field.current.value); }, []);
  const words = plain(useDeferredValue(text)).split(/\s+/).filter(Boolean);
  const matches = (value: string) => words.every((word) => plain(value).includes(word));
  const close = () => { setOpen(false); setText(''); };

  const shown = menu
    .map(({ title, entries }) => ({
      title,
      entries: words.length === 0
        ? entries.map((entry) => ({ ...entry, parts: [] as typeof entries }))
        : entries.map((entry) => ({ ...entry, parts: (entry.parts ?? []).filter((part) => matches(part.words)) })).filter((entry) => entry.parts.length > 0 || matches(entry.words)),
    }))
    .filter(({ entries }) => entries.length > 0);
  const here = menu.flatMap(({ entries }) => entries).find(({ href }) => href === path)?.name ?? 'Accueil de la documentation';

  return (
    <aside className={open ? 'menu is-open' : 'menu'}>
      <button type="button" className="menu-button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
        {here}<ChevronDown size={20} aria-hidden />
      </button>
      <div id="menu" className="menu-list">
        <label className="search">
          <Search size={18} aria-hidden />
          <input ref={field} type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Chercher" aria-label="Chercher dans la documentation" />
        </label>
        <nav aria-label="Documentation">
          {shown.map(({ title, entries }) => (
            <section key={title}>
              <h2>{title}</h2>
              <ul>
                {entries.map(({ href, name, parts }) => (
                  <li key={href}>
                    <Link href={href} aria-current={href === path ? 'page' : undefined} onClick={close}>{name}</Link>
                    {parts.length > 0 && <ul>{parts.map((part) => <li key={part.href}><Link href={part.href} onClick={close}>{part.name}</Link></li>)}</ul>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {shown.length === 0 && <p>Rien pour « {text} ». Essayez un autre mot, par exemple « trajet ».</p>}
        </nav>
      </div>
    </aside>
  );
}
