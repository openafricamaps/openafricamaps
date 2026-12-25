'use client';

import { type KeyboardEvent, type ReactNode, useRef, useSyncExternalStore } from 'react';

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
export function Examples({ id, ...panels }: { id: string } & Record<Language, ReactNode>) {
  const chosen = useSyncExternalStore(follow, read, () => 'js' as const);
  const tabs = useRef<HTMLDivElement>(null);
  const choose = (language: Language) => {
    // The examples above change height: keep this one where it is.
    const before = tabs.current!.getBoundingClientRect().top;
    localStorage.setItem(KEY, language);
    window.dispatchEvent(new Event(CHANGED));
    requestAnimationFrame(() => window.scrollBy({ top: tabs.current!.getBoundingClientRect().top - before, behavior: 'instant' }));
  };
  const move = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (LANGUAGES.findIndex((language) => language.id === chosen) + step + LANGUAGES.length) % LANGUAGES.length;
    choose(LANGUAGES[next].id);
    tabs.current!.querySelectorAll('button')[next].focus();
  };
  return (
    <div className="examples">
      <div ref={tabs} role="tablist" aria-label="Langage de l’exemple" onKeyDown={move}>
        {LANGUAGES.map((language) => (
          <button key={language.id} type="button" role="tab" id={`${id}-${language.id}`} aria-controls={`${id}-exemple`} aria-selected={language.id === chosen} tabIndex={language.id === chosen ? 0 : -1} onClick={() => choose(language.id)}>{language.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-exemple`} aria-labelledby={`${id}-${chosen}`}>{panels[chosen]}</div>
    </div>
  );
}
