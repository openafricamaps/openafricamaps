'use client';

import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { Field, TextInput } from '@/components/forms/field';
import { Card } from '@/components/ui/card';
import { slugify, type Position } from '@/domain/place';
import { TONES, type Tone } from '@/domain/tones';
import { at } from '@/lib/api';
import { formatNumber, plural } from '@/lib/format';

interface Entry {
  id: string;
  name: string;
  count: number;
  center: Position;
}

const toneOfLetter = (letter: string) => (Object.keys(TONES) as Tone[])[letter.charCodeAt(0) % Object.keys(TONES).length];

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
        <Field label="Trouver un quartier" className="max-w-sm">
          {(control) => (
            <TextInput
              {...control}
              type="search"
              autoComplete="off"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          )}
        </Field>
        <p role="status" className="figures pb-2.5 text-sm text-muted-foreground">
          {plural(shown, 'quartier')}
        </p>
      </div>
      {shown === 0 && (
        <p className="mt-10">
          Aucun quartier à ce nom.{' '}
          <Link href={`/carte?q=${encodeURIComponent(text)}`} className="link">
            Chercher « {text} » sur la carte
          </Link>
        </p>
      )}
      <div className="mt-8 gap-x-4 sm:columns-2 lg:columns-3">
        {letters.map(([letter, list]) => (
          <section key={letter} aria-label={`Lettre ${letter}`} className="mb-4 break-inside-avoid">
            <Card className="gap-2 px-4 py-4">
              <h2 data-tone={toneOfLetter(letter)} className="title grid h-9 w-fit min-w-9 place-items-center rounded-lg bg-tone-wash px-2 text-lg text-tone">
                {letter}
              </h2>
              <ul>
                {list.map((entry) => (
                  <li key={entry.id} className="break-inside-avoid">
                    <Link
                      href={`/carte?quartier=${entry.id}&centre=${at(entry.center)}&zoom=14.5`}
                      className="-mx-2 flex min-h-10 items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent"
                    >
                      <span>{entry.name}</span>
                      <span className="figures text-muted-foreground">
                        {formatNumber(entry.count)}
                        <span className="sr-only"> lieux</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        ))}
      </div>
    </>
  );
}
