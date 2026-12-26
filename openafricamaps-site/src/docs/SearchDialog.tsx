'use client';

import { AlertTriangle, BookOpen, CornerDownLeft, FileText, Hash, Map, Search, Terminal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useMemo, useState } from 'react';
import { Command, CommandFooter, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemIcon, CommandList, CommandSearch } from '@/components/keyframery/command';
import { Dialog, DialogBackdrop, DialogContent, DialogShortcut, DialogTitle, DialogTrigger } from '@/components/keyframery/dialog';
import type { Lang } from '@/langue';
import { type Found, type Kind, look } from './look';
import type { DocsTexts } from './texts';

const ICONS: Record<Kind, typeof Map> = { page: FileText, endpoint: Terminal, guide: BookOpen, field: Hash, error: AlertTriangle, site: Map };

/** The search of the whole site: pages, endpoints, parameters, guides, errors, and the map. */
export function SearchDialog({ lang, t }: { lang: Lang; t: DocsTexts['search'] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [index, setIndex] = useState<Found[] | 'failed' | null>(null);
  const query = useDeferredValue(text);
  const groups = useMemo(() => (Array.isArray(index) ? look(index, query) : []), [index, query]);

  const load = () => {
    if (Array.isArray(index)) return;
    fetch(`/docs-index/${lang}`).then((answer) => (answer.ok ? answer.json() : Promise.reject(answer.status))).then(setIndex, () => setIndex('failed'));
  };
  const show = (next: boolean) => {
    if (next) load();
    else setText('');
    setOpen(next);
  };
  const go = (value: string) => {
    const [, href] = value.split(' ');
    show(false);
    // The map and the home page have their own frame: the browser loads them.
    if (/^(\/fr)?\/docs/.test(href)) router.push(href);
    else window.location.assign(href);
  };

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger shortcut="mod+k" className="search-button" onPointerEnter={load}><Search aria-hidden /><span>{t.button}</span><DialogShortcut /></DialogTrigger>
      <DialogBackdrop />
      <DialogContent className="search-sheet">
        <DialogTitle className="sr-only">{t.title}</DialogTitle>
        <Command filter={() => true} autoHighlight loop onQueryChange={setText} onAction={go} className="rounded-none shadow-none">
          <CommandSearch><Search aria-hidden /><CommandInput aria-label={t.title} placeholder={t.placeholder} /></CommandSearch>
          {groups.length === 0 && <p className="search-none" role="status">{index === null ? t.loading : index === 'failed' ? t.failed : t.none}</p>}
          <CommandList className="search-list">
            {groups.map(({ kind, found }) => {
              const Icon = ICONS[kind];
              return (
                <CommandGroup key={kind}>
                  <CommandGroupLabel>{query.trim() ? t.kinds[kind] : t.start}</CommandGroupLabel>
                  {found.map(({ id, href, title, page, parts }) => (
                    <CommandItem key={id} value={`${id} ${href}`} label={title} className="search-item">
                      <CommandItemIcon><Icon /></CommandItemIcon>
                      <span className="search-text">
                        <span>{title}<small>{page}</small></span>
                        {parts.length > 0 && <small>{parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</small>}
                      </span>
                      <CornerDownLeft size={14} aria-hidden className="search-enter" />
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
          </CommandList>
          <CommandFooter className="search-keys"><span><kbd>↑</kbd><kbd>↓</kbd> {t.move}</span><span><kbd>↵</kbd> {t.open}</span><span><kbd>Esc</kbd> {t.leave}</span></CommandFooter>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
