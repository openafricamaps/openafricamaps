'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteControl,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompleteStatus,
} from '@/components/keyframery/autocomplete';
import { SuggestionRow, useChoice, useSuggestions } from '@/components/site/search-box';
import type { Suggestion } from '@/server/geo';
import type { Position } from '@/domain/place';

/** Choisit un point par son nom : un lieu, un quartier ou une rue. */
export function PointSearch({
  label,
  placeholder,
  onChoose,
}: {
  label: string;
  placeholder: string;
  onChoose: (point: { name: string; position: Position }) => void;
}) {
  const [text, setText] = useState('');
  const { items, note, waiting } = useSuggestions(text);
  const points = (items as Suggestion[]).filter((item) => item.kind !== 'section');
  const choice = useChoice(points, text, {
    onText: setText,
    onChoose: ({ name, position }) => onChoose({ name, position }),
  });
  return (
    <Autocomplete
      value={text}
      {...choice}
      items={points.map((item) => ({ value: `${item.kind}|${item.id}`, label: item.name }))}
      filter={false}
      status={waiting ? 'loading' : 'idle'}
      presentation="popover"
    >
      <AutocompleteControl className="[&>svg]:top-3.5 [&>svg]:left-3.5 [&>svg]:size-4 md:[&>svg]:top-3">
        <AutocompleteInput
          aria-label={label}
          placeholder={placeholder}
          autoComplete="off"
          className="h-11 rounded-md bg-card text-base md:h-10 md:text-sm [--field-line:var(--input)] placeholder:text-muted-foreground group-has-[>svg]/control:pl-10 dark:[--field-line:var(--input)]"
        />
        <Search aria-hidden />
      </AutocompleteControl>
      <AutocompleteContent className="min-w-[17rem] rounded-md">
        <AutocompleteStatus className="px-3.5 pt-3 pb-2 text-sm">
          {waiting && points.length === 0 ? 'Recherche…' : (note ?? '')}
        </AutocompleteStatus>
        <AutocompleteList className="max-h-[min(22rem,50dvh)]">
          {points.map((item) => (
            <AutocompleteItem
              key={`${item.kind}|${item.id}`}
              value={`${item.kind}|${item.id}`}
              label={item.name}
              className="min-h-12 py-1.5"
            >
              <SuggestionRow item={item} />
            </AutocompleteItem>
          ))}
        </AutocompleteList>
      </AutocompleteContent>
    </Autocomplete>
  );
}
