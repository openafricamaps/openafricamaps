'use client';

import { CornerDownRight, MapPinned, Route, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import {
  Autocomplete,
  AutocompleteClear,
  AutocompleteContent,
  AutocompleteControl,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompleteStatus,
} from '@/components/keyframery/autocomplete';
import { PendingBar } from '@/components/site/pending-bar';
import { CategoryIcon } from '@/components/ui/icons';
import { findSection } from '@/domain/categories';
import { placePath } from '@/domain/place';
import { ApiFailure, FAILURE_TEXT, at, getJson } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Suggestion, Suggestions } from '@/server/geo';

export function suggestionPath(item: Suggestion): string {
  switch (item.kind) {
    case 'section':
      return `/carte?rubrique=${item.id}`;
    case 'place':
      return placePath(item);
    case 'area':
      return `/carte?quartier=${item.id}&centre=${at(item.position)}&zoom=14.5`;
    case 'address':
      return `/carte?adresse=${encodeURIComponent(item.name)}&centre=${at(item.position)}&zoom=16`;
  }
}

const key = (item: Suggestion) => `${item.kind}|${item.id}`;

/** Suggestions pour un texte, avec un court délai pendant la frappe. */
export function useSuggestions(text: string) {
  const [state, setState] = useState<{ text: string; items: Suggestion[]; note: string | null }>({
    text: '',
    items: [],
    note: null,
  });
  const query = text.trim();
  useEffect(() => {
    if (query.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { items, complete } = await getJson<Suggestions>('/api/suggest', { q: query }, abort.signal);
        const note = complete
          ? items.length === 0
            ? 'Rien à ce nom. Appuyez sur Entrée pour chercher sur la carte.'
            : null
          : 'Le service de cartes ne répond pas : liste incomplète.';
        setState({ text: query, items, note });
      } catch (error) {
        if (abort.signal.aborted) return;
        const note = error instanceof ApiFailure ? FAILURE_TEXT[error.kind] : FAILURE_TEXT.error;
        setState({ text: query, items: [], note });
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);
  const waiting = query.length >= 2 && state.text !== query;
  return query.length < 2 ? { items: [], note: null, waiting: false } : { ...state, waiting };
}

/**
 * Dit quelle suggestion est choisie. Quand le texte tapé est déjà le nom
 * entier, le choix ne change pas le texte : seule la fermeture de la liste le
 * signale.
 */
export function useChoice<T extends Suggestion>(
  items: readonly T[],
  text: string,
  { onText, onChoose }: { onText: (text: string) => void; onChoose: (item: T) => void },
) {
  const handled = useRef(false);
  const highlighted = useRef<string | null>(null);
  return {
    onHighlight(value: string | null) {
      if (value) highlighted.current = value;
    },
    onValueChange(value: string, { item }: { item?: { value: string } }) {
      onText(value);
      const chosen = item && items.find((i) => key(i) === item.value);
      if (!chosen) return;
      handled.current = true;
      onChoose(chosen);
    },
    onOpenChange(open: boolean, { reason }: { reason: string }) {
      if (open || reason !== 'item-press') return;
      const same = items.filter((i) => i.name === text);
      const chosen = same.find((i) => key(i) === highlighted.current) ?? same[0];
      if (!handled.current && chosen) onChoose(chosen);
      handled.current = false;
    },
  };
}

export function SuggestionRow({ item }: { item: Suggestion }) {
  const section = item.kind === 'section' ? findSection(item.id) : undefined;
  return (
    <>
      <span className="grid size-5 shrink-0 place-items-center text-muted-foreground">
        {section ? (
          <CategoryIcon category={section.categories[0]} className="size-[1.125rem]" />
        ) : item.kind === 'area' ? (
          <MapPinned aria-hidden className="size-[1.125rem]" />
        ) : item.kind === 'address' ? (
          <Route aria-hidden className="size-[1.125rem]" />
        ) : (
          <CategoryIcon category={null} className="size-[1.125rem]" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.9375rem] font-semibold">{item.name}</span>
        <span className="block truncate text-[0.8125rem] text-muted-foreground">
          {item.kind === 'section' ? 'Rubrique du guide' : (item.detail ?? '')}
        </span>
      </span>
      <CornerDownRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground opacity-0 group-data-highlighted/item:opacity-100"
      />
    </>
  );
}

export function SearchBox({
  size = 'md',
  initial = '',
  className,
}: {
  size?: 'md' | 'lg';
  initial?: string;
  className?: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [moving, startMove] = useTransition();
  const { items, note, waiting } = useSuggestions(text);
  // Le choix d'une suggestion envoie aussi le texte : on n'y répond qu'une fois.
  const chosen = useRef(false);

  const go = (path: string) => {
    chosen.current = true;
    startMove(() => router.push(path));
  };
  const choice = useChoice(items as Suggestion[], text, {
    onText: (value) => {
      setText(value);
      chosen.current = false;
    },
    onChoose: (item) => go(suggestionPath(item)),
  });

  return (
    <form
      role="search"
      className={cn('min-w-0', className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !chosen.current) {
          startMove(() => router.push(`/carte?q=${encodeURIComponent(text.trim())}`));
        }
        chosen.current = false;
      }}
    >
      <Autocomplete
        value={text}
        {...choice}
        items={items.map((item) => ({ value: key(item), label: item.name }))}
        filter={false}
        status={waiting ? 'loading' : 'idle'}
        presentation="popover"
      >
        <AutocompleteControl
          className={cn('[&>svg]:left-3.5', size === 'lg'
              ? '[&>svg]:top-[1.125rem] [&>svg]:size-5 [&>svg]:text-[#4d5c79] has-[input:focus-visible]:[&>svg]:text-[#14203c]'
              : '[&>svg]:top-3 [&>svg]:size-5')}
        >
          <AutocompleteInput
            aria-label="Chercher un lieu, une adresse ou un quartier"
            placeholder={size === 'lg' ? 'Pharmacie, Badalabougou…' : 'Chercher un lieu'}
            autoComplete="off"
            enterKeyHint="search"
            className={cn(
              'rounded-md bg-card text-base placeholder:text-muted-foreground group-has-[>svg]/control:pl-11',
              '[--field-line:var(--input)] dark:[--field-line:var(--input)]',
              // Sur la couverture indigo, le champ reste blanc dans les deux thèmes.
              size === 'lg'
                ? 'h-14 bg-white text-lg text-[#14203c] [--field-line:transparent] placeholder:text-[#4d5c79] dark:[--field-line:transparent]'
                : 'h-11',
            )}
          />
          <Search aria-hidden />
          <AutocompleteClear
            aria-label="Effacer"
            className={cn('size-9', size === 'lg' ? 'top-2.5 right-2.5 text-[#4d5c79] hover:text-[#14203c]' : 'top-1 right-1')}
          />
        </AutocompleteControl>
        <AutocompleteContent className="min-w-[17rem] rounded-md">
          <AutocompleteStatus className="px-3.5 pt-3 pb-2 text-sm">
            {waiting && items.length === 0 ? 'Recherche…' : (note ?? '')}
          </AutocompleteStatus>
          <AutocompleteList className="max-h-[min(24rem,60dvh)]">
            {items.map((item) => (
              <AutocompleteItem key={key(item)} value={key(item)} label={item.name} className="min-h-12 py-1.5">
                <SuggestionRow item={item} />
              </AutocompleteItem>
            ))}
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>
      {moving && <PendingBar />}
    </form>
  );
}
