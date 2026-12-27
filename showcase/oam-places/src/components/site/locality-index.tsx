'use client';

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { TextInput } from '@/components/forms/field';
import { slugify, type Position } from '@/domain/place';
import { at } from '@/lib/api';
import { formatNumber, plural } from '@/lib/format';

interface Entry {
  id: string;
  name: string;
  count: number;
  center: Position;
}

/** L'index de fin de guide : tous les quartiers, par lettre. */
export function LocalityIndex({ entries }: { entries: readonly Entry[] }) {
  const [text, setText] = useState('');
  const needle = slugify(useDeferredValue(text));
  const letters = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const entry of entries) {
      const slug = slugify(entry.name);
      if (needle && !slug.includes(needle)) continue;
      const letter = /^[a-z]/.test(slug) ? slug[0]!.toUpperCase() : '0–9';
      groups.set(letter, [...(groups.get(letter) ?? []), entry]);
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b, 'fr'));
  }, [entries, needle]);
  const shown = letters.reduce((sum, [, list]) => sum + list.length, 0);

  return (
    <>
      <div className="mt-8 flex flex-wrap items-end gap-x-6 gap-y-2">
        <div className="w-full max-w-sm">
          <label htmlFor="filtre" className="font-semibold">
            Trouver un quartier
          </label>
          <TextInput
            id="filtre"
            type="search"
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="mt-2"
          />
        </div>
        <p role="status" className="figures pb-2.5 text-muted-foreground">
          {plural(shown, 'quartier')}
        </p>
      </div>
      {shown === 0 && (
        <p className="mt-10 text-lg">
          Aucun quartier à ce nom.{' '}
          <Link href={`/carte?q=${encodeURIComponent(text)}`} className="link">
            Chercher « {text} » sur la carte
          </Link>
        </p>
      )}
      <div className="mt-10 gap-x-12 sm:columns-2 lg:columns-3">
        {letters.map(([letter, list]) => (
          <section key={letter} aria-label={`Lettre ${letter}`} className="mb-8">
            <h2 className="title border-b pb-1.5 text-3xl">{letter}</h2>
            <ul className="mt-1.5">
              {list.map((entry) => (
                <li key={entry.id} className="break-inside-avoid">
                  <Link
                    href={`/carte?quartier=${entry.id}&centre=${at(entry.center)}&zoom=14.5`}
                    className="group flex min-h-10 items-baseline gap-2.5 py-1.5"
                  >
                    <span className="font-semibold group-hover:underline">{entry.name}</span>
                    <span aria-hidden className="leader" />
                    <span className="figures">
                      {formatNumber(entry.count)}
                      <span className="sr-only"> lieux</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
