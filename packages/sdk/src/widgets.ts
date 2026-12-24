import type { OamClient } from './client';
import type { CoordinateInput, PlaceItem } from './types';

export interface AutocompleteWidgetOptions {
  country?: string;
  lang?: string;
  at?: CoordinateInput;
  limit?: number;
  /** Also search outside the default country. */
  worldwide?: boolean;
  minChars?: number;
  debounceMs?: number;
  onSelect: (result: {
    name: string;
    latitude: number;
    longitude: number;
  }) => void;
}

/**
 * Attaches an accessible autocomplete dropdown to an HTMLInputElement in browsers.
 */
export function createAddressAutocomplete(
  input: HTMLInputElement,
  client: OamClient,
  options: AutocompleteWidgetOptions,
): () => void {
  if (typeof document === 'undefined') return () => {};

  const minChars = options.minChars ?? 3;
  const debounceMs = options.debounceMs ?? 200;
  const list = document.createElement('ul');
  list.setAttribute('role', 'listbox');
  list.style.cssText =
    'position:relative;margin:4px 0 0;padding:0;list-style:none;border:1px solid #d1d5db;border-radius:6px;background:#fff;max-height:220px;overflow:auto;display:none;z-index:1000;';
  input.parentElement?.appendChild(list);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let seq = 0;

  const clear = () => {
    list.innerHTML = '';
    list.style.display = 'none';
  };

  const onInput = () => {
    const q = input.value.trim();
    if (timer) clearTimeout(timer);
    if (q.length < minChars) {
      clear();
      return;
    }
    const callSeq = ++seq;
    timer = setTimeout(() => {
      void client
        .autocomplete({
          q,
          country: options.country,
          lang: options.lang,
          at: options.at,
          limit: options.limit,
          worldwide: options.worldwide,
        })
        .then((res) => {
          if (callSeq !== seq) return;
          list.innerHTML = '';
          list.style.display = 'none';
          for (const item of res.data) {
            const { location } = item;
            // An area without a known centre cannot be selected.
            if (!location) continue;
            // Several streets share a name: say where each one is.
            const label = item.displayName ?? item.name;
            const li = document.createElement('li');
            li.setAttribute('role', 'option');
            li.textContent = label;
            li.style.cssText =
              'padding:8px 12px;cursor:pointer;font-size:14px;border-bottom:1px solid #f3f4f6;';
            li.addEventListener('click', () => {
              input.value = label;
              clear();
              options.onSelect({
                name: item.name,
                latitude: location.latitude,
                longitude: location.longitude,
              });
            });
            list.appendChild(li);
            list.style.display = 'block';
          }
        })
        .catch(() => clear());
    }, debounceMs);
  };

  input.addEventListener('input', onInput);
  return () => {
    if (timer) clearTimeout(timer);
    input.removeEventListener('input', onInput);
    list.remove();
  };
}

export function renderPlacesList(
  container: HTMLElement,
  places: readonly PlaceItem[],
): void {
  if (typeof document === 'undefined') return;
  container.innerHTML = '';
  for (const place of places) {
    const row = document.createElement('div');
    row.style.cssText = 'padding:8px 10px;border-bottom:1px solid #e5e7eb;';
    const title = document.createElement('strong');
    title.textContent = place.name;
    row.appendChild(title);
    if (place.address) {
      const meta = document.createElement('div');
      meta.textContent = place.address;
      meta.style.cssText = 'font-size:12px;color:#6b7280;';
      row.appendChild(meta);
    }
    container.appendChild(row);
  }
}
