'use client';

import { Search, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** Les filtres vivent dans l'adresse : une vue se partage et se retrouve. */
function useFilter() {
  const router = useRouter();
  const path = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const set = (name: string, value: string | null) => {
    const next = new URLSearchParams(search);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete('page');
    const query = next.toString();
    start(() => router.replace((query ? `${path}?${query}` : path) as never, { scroll: false }));
  };
  return { value: (name: string) => search.get(name), set, pending };
}

export function SearchBox({ label, placeholder }: { label: string; placeholder: string }) {
  const { value, set, pending } = useFilter();
  const current = value('q') ?? '';
  const [text, setText] = useState(current);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set('q', next.trim()), 300);
  };
  return (
    <div className="relative w-full sm:w-72">
      <Search
        aria-hidden
        className={cn('text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2', pending && 'animate-pulse')}
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        maxLength={80}
        onChange={(event) => change(event.target.value)}
        className="bg-card h-10 px-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          aria-label="Effacer la recherche"
          onClick={() => change('')}
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

export function Choice({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  /** La première option est « tout » : sa valeur est vide. */
  options: { value: string; label: string; count?: number }[];
}) {
  const { value, set } = useFilter();
  const current = value(name) ?? '';
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((option) => {
        const on = option.value === current;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => set(name, option.value || null)}
            className={cn(
              'h-10 rounded-md px-3 text-sm font-semibold whitespace-nowrap',
              on ? 'bg-board text-board-foreground dark:bg-taxi dark:text-board' : 'hover:bg-card text-muted-foreground',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
