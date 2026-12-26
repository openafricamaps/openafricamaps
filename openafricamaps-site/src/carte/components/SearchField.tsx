import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { LocateFixed, Search, X } from 'lucide-react';
import { distance } from '../lib/format';
import { meters } from '../lib/geo';
import { errorText } from '../lib/oam';
import { suggest, type Found } from '../lib/search';
import { locate } from '../lib/state';
import { useDebounced } from '../lib/useAsync';
import { mapCenter } from '../map/map';
import { FoundIcon } from './FoundRow';
import { IconButton, toast } from './ui';
import { tr } from '../lib/i18n';

const MIN_LETTERS = 2;

interface Props {
  label: string;
  placeholder: string;
  /** Text shown when the field is not being edited. */
  value: string;
  onPick: (found: Found) => void;
  /** Enter without choosing a line. Picks the first line when absent. */
  onSubmit?: (text: string) => void;
  onClear?: () => void;
  withPosition?: boolean;
}

export function SearchField({ label, placeholder, value, onPick, onSubmit, onClear, withPosition }: Props) {
  const list = useId();
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<{ query: string; items: Found[]; error?: string }>({ query: '', items: [] });
  const query = useDebounced(text.trim(), 220);

  useEffect(() => setText(value), [value]);

  useEffect(() => {
    if (!open || query.length < MIN_LETTERS) return;
    let stale = false;
    suggest(query, mapCenter()).then(
      (items) => {
        if (stale) return;
        setResult({ query, items });
        setActive(-1);
      },
      (error: unknown) => !stale && setResult({ query, items: [], error: errorText(error) }),
    );
    return () => {
      stale = true;
    };
  }, [query, open]);

  const ready = open && query.length >= MIN_LETTERS && result.query === query;
  const items = ready ? result.items : [];

  const pick = (found: Found) => {
    setText(found.title);
    setOpen(false);
    onPick(found);
  };
  const submit = async () => {
    const typed = text.trim();
    if (!typed) return;
    if (active >= 0 && items[active]) return pick(items[active]);
    if (onSubmit) {
      setOpen(false);
      return onSubmit(typed);
    }
    try {
      const [first] = items.length ? items : await suggest(typed, mapCenter());
      if (first) pick(first);
      else toast(tr('No result. Try a neighborhood or a well-known place.', 'Aucun résultat. Essayez un quartier ou un lieu connu.'));
    } catch (error) {
      toast(errorText(error));
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void submit();
    } else if (event.key === 'Escape') setOpen(false);
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((at) => Math.max(-1, Math.min(items.length - 1, at + step)));
    }
  };
  const choosePosition = async () => {
    try {
      const point = await locate();
      pick({ key: 'me', title: tr('My position', 'Ma position'), subtitle: '', point });
    } catch (error) {
      toast(errorText(error));
    }
  };

  return (
    <div className="search" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <Search size={18} aria-hidden className="search-icon" />
      <input
        type="search" role="combobox" aria-label={label} placeholder={placeholder} value={text}
        aria-expanded={ready} aria-controls={list} aria-autocomplete="list" autoComplete="off" enterKeyHint="search"
        aria-activedescendant={active >= 0 ? `${list}-${active}` : undefined}
        onChange={(event) => { setText(event.target.value); setOpen(true); }}
        onFocus={(event) => event.target.select()} onKeyDown={onKeyDown}
      />
      {text && (
        <IconButton label={tr('Clear', 'Effacer')} onClick={() => { setText(''); setOpen(false); onClear?.(); }}>
          <X size={18} />
        </IconButton>
      )}
      {withPosition && !text && (
        <IconButton label={tr('Use my position', 'Utiliser ma position')} onClick={() => void choosePosition()}>
          <LocateFixed size={18} />
        </IconButton>
      )}
      {ready && (
        <ul className="suggestions" id={list} role="listbox" aria-label={tr(`Suggestions for ${label}`, `Propositions pour ${label}`)}>
          {items.map((found, index) => (
            <li
              key={`${found.key}-${index}`} id={`${list}-${index}`} role="option" aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()} onClick={() => pick(found)}
            >
              <FoundIcon category={found.category} />
              <span className="grow">
                <span className="title">{found.title}</span>
                <span className="subtitle">{found.subtitle}</span>
              </span>
              {found.key !== 'point' && <span className="aside">{distance(meters(found.point, mapCenter()))}</span>}
            </li>
          ))}
          {items.length === 0 && (
            <li className="none">{result.error ?? tr('No result. Try a neighborhood or a well-known place.', 'Aucun résultat. Essayez un quartier ou un lieu connu.')}</li>
          )}
        </ul>
      )}
    </div>
  );
}
