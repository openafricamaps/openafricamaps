'use client';

import { type ReactNode, useRef, useSyncExternalStore } from 'react';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/keyframery/tabs';

const KEY = 'oam.docs.langage';
const CHANGED = 'oam-docs-langage';
const LANGUAGES = [{ id: 'js', label: 'JavaScript' }, { id: 'dart', label: 'Flutter' }, { id: 'curl', label: 'curl' }] as const;
type Language = (typeof LANGUAGES)[number]['id'];

const follow = (changed: () => void) => {
  window.addEventListener(CHANGED, changed);
  window.addEventListener('storage', changed);
  return () => {
    window.removeEventListener(CHANGED, changed);
    window.removeEventListener('storage', changed);
  };
};
const read = (): Language => LANGUAGES.find(({ id }) => id === localStorage.getItem(KEY))?.id ?? 'js';

/** The same request in three languages. The choice holds for every example. */
export function Examples({ label, ...panels }: { label: string } & Record<Language, ReactNode>) {
  const chosen = useSyncExternalStore(follow, read, () => 'js' as const);
  const root = useRef<HTMLDivElement>(null);
  const choose = (language: string | null) => {
    if (!language || language === chosen) return;
    // The examples above change height: keep this one where it is.
    const before = root.current!.getBoundingClientRect().top;
    localStorage.setItem(KEY, language);
    window.dispatchEvent(new Event(CHANGED));
    requestAnimationFrame(() => window.scrollBy({ top: root.current!.getBoundingClientRect().top - before, behavior: 'instant' }));
  };
  return (
    <div ref={root} className="examples">
      <Tabs value={chosen} onValueChange={choose}>
        <TabsList aria-label={label}>{LANGUAGES.map(({ id, label: name }) => <TabsTab key={id} value={id}>{name}</TabsTab>)}</TabsList>
        {LANGUAGES.map(({ id }) => <TabsPanel key={id} value={id}>{panels[id]}</TabsPanel>)}
      </Tabs>
    </div>
  );
}
