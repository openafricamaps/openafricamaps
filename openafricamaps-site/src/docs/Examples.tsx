'use client';

import { type ReactNode, useEffect, useRef, useSyncExternalStore } from 'react';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/keyframery/tabs';
import { type Language, LANGUAGES } from './languages';

const KEY = 'oam.docs.langage';
const CHANGED = 'oam-docs-langage';

const follow = (changed: () => void) => {
  window.addEventListener(CHANGED, changed);
  window.addEventListener('storage', changed);
  return () => {
    window.removeEventListener(CHANGED, changed);
    window.removeEventListener('storage', changed);
  };
};
const read = (): Language => LANGUAGES.find(({ id }) => id === localStorage.getItem(KEY))?.id ?? 'js';

/** The same request with each SDK, and with curl. The choice holds for every example. */
export function Examples({ label, panels }: { label: string; panels: Record<Language, ReactNode> }) {
  const chosen = useSyncExternalStore(follow, read, () => 'js' as const);
  const root = useRef<HTMLDivElement>(null);
  // On a phone the list is wider than the screen: the chosen language stays in sight.
  useEffect(() => {
    const list = root.current!.querySelector<HTMLElement>('.languages')!;
    const tab = list.querySelectorAll('[role="tab"]')[LANGUAGES.findIndex(({ id }) => id === chosen)].getBoundingClientRect();
    const box = list.getBoundingClientRect();
    list.scrollLeft += tab.left + tab.width / 2 - box.left - box.width / 2;
  }, [chosen]);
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
        <div className="languages"><TabsList aria-label={label}>{LANGUAGES.map(({ id, label: name }) => <TabsTab key={id} value={id}>{name}</TabsTab>)}</TabsList></div>
        {LANGUAGES.map(({ id }) => <TabsPanel key={id} value={id}>{panels[id]}</TabsPanel>)}
      </Tabs>
    </div>
  );
}
