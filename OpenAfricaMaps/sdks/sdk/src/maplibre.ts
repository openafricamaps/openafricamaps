import type { OamClient } from './client';

/** `white`, `grayscale` and `black` need a Protomaps basemap: see `mapStyles()`. */
export type OamMapTheme = 'light' | 'dark' | 'white' | 'grayscale' | 'black';

export interface MapLibreInitOptions {
  style: string;
  /** Absent when MapLibre shows its own credits: its types refuse `true`. */
  attributionControl?: false;
  transformRequest: (
    url: string,
    resourceType?: string,
  ) => { url: string; headers?: Record<string, string> };
}

export interface OamAttributionControlOptions {
  /** Theme of the map the badge is on, `light` by default. */
  theme?: OamMapTheme;
  /** Page of "All licences" (defaults to `client.legalUrl()`). */
  legalUrl?: string;
  /** Name for screen readers, also shown when the mouse is over the badge. */
  ariaLabel?: string;
  /** Language of its name and of its window, `fr` by default. */
  lang?: 'fr' | 'en';
}

export interface OamAttributionControl {
  onAdd(): HTMLElement;
  onRemove(): void;
  setTheme(theme: OamMapTheme): void;
  setLang(lang: 'fr' | 'en'): void;
}

const DARK_THEMES = new Set<OamMapTheme>(['dark', 'black']);

export const isDarkTheme = (theme: OamMapTheme): boolean =>
  DARK_THEMES.has(theme);

const CREDITS = '© OpenStreetMap';
const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
const COD_AB_URL = 'https://data.humdata.org/dashboards/cod';
const CREDITS_WORDS = {
  fr: {
    title: 'Données et licences',
    places: 'Rues et lieux',
    borders: 'Limites administratives',
    all: 'Toutes les licences',
    close: 'Fermer',
  },
  en: {
    title: 'Data and licences',
    places: 'Streets and places',
    borders: 'Administrative borders',
    all: 'All licences',
    close: 'Close',
  },
};

function buildOamSymbolSvg(dark: boolean, size = 18): string {
  const frameColor = dark ? '#EDE6E4' : '#241C19';
  const dotColor = dark ? '#C96A4B' : '#C4502A';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="${size}" height="${size}" aria-hidden="true"><g transform="translate(-40.53, -40.53) scale(0.26667)"><path d="M4.95 0.962 7.084 3.275Q7.142 3.337 7.159 3.41Q7.176 3.482 7.151 3.564L6.171 6.86Q6.156 6.912 6.126 6.953Q6.095 6.994 6.05 7.024Q6.004 7.054 5.955 7.066Q5.905 7.078 5.851 7.072L1.829 6.625Q1.779 6.62 1.735 6.599Q1.691 6.579 1.654 6.543Q1.618 6.508 1.596 6.465Q1.573 6.422 1.566 6.372L1.033 2.82Q1.026 2.771 1.034 2.725Q1.042 2.678 1.065 2.635Q1.088 2.591 1.122 2.558Q1.156 2.526 1.201 2.505L4.601 0.894Q4.645 0.873 4.692 0.867Q4.738 0.862 4.786 0.871Q4.835 0.88 4.875 0.903Q4.916 0.926 4.95 0.962ZM5.95 4.2Q5.95 3.905 5.836 3.635Q5.781 3.506 5.702 3.389Q5.624 3.273 5.525 3.175Q5.427 3.076 5.311 2.998Q5.194 2.919 5.065 2.864Q4.795 2.75 4.5 2.75Q4.205 2.75 3.935 2.864Q3.806 2.919 3.689 2.998Q3.573 3.076 3.475 3.175Q3.376 3.273 3.298 3.389Q3.219 3.506 3.164 3.635Q3.05 3.905 3.05 4.2Q3.05 4.495 3.164 4.765Q3.219 4.894 3.298 5.011Q3.376 5.127 3.475 5.225Q3.573 5.324 3.689 5.402Q3.806 5.481 3.935 5.536Q4.205 5.65 4.5 5.65Q4.795 5.65 5.065 5.536Q5.194 5.481 5.311 5.402Q5.427 5.324 5.525 5.225Q5.624 5.127 5.702 5.011Q5.781 4.894 5.836 4.765Q5.95 4.495 5.95 4.2Z" transform="translate(115.999 128.388) scale(96.637256)" fill="${frameColor}"/><path d="M5.6 4.2C5.6 4.808 5.108 5.3 4.5 5.3C3.892 5.3 3.4 4.808 3.4 4.2C3.4 3.592 3.892 3.1 4.5 3.1C5.108 3.1 5.6 3.592 5.6 4.2Z" transform="translate(115.999 128.388) scale(96.637256)" fill="${dotColor}"/></g></svg>`;
}

/**
 * Generates ready-to-pass `new maplibregl.Map(...)` options that inject the
 * client API key cleanly on tile and style requests targeting this OAM server.
 *
 * Sets `attributionControl: false` by default so you can pair it with
 * `createOamAttributionControl(client)` for the credits, which the licence
 * of the data requires.
 */
export function createMapLibreOptions(
  client: OamClient,
  opts?: {
    style?: OamMapTheme;
    lang?: string;
    attributionControl?: boolean;
  },
): MapLibreInitOptions {
  const styleId = opts?.style ?? 'light';
  const origin = new URL(client.baseUrl).origin;
  const styleUrl = new URL(
    `${client.baseUrl}/maps/styles/${encodeURIComponent(styleId)}`,
  );
  if (opts?.lang) styleUrl.searchParams.set('lang', opts.lang);

  return {
    style: styleUrl.toString(),
    ...(opts?.attributionControl ? {} : { attributionControl: false }),
    transformRequest(url: string) {
      if (client.apiKey) {
        try {
          if (new URL(url, origin).origin === origin) {
            return {
              url,
              headers: { Authorization: `Bearer ${client.apiKey}` },
            };
          }
        } catch {
          // Ignore malformed or non-HTTP URLs without attaching credentials.
        }
      }
      return { url };
    },
  };
}

/** The window of the credits: where the data comes from. Closing removes it. */
function openCreditsWindow(
  parent: HTMLElement,
  dark: boolean,
  lang: 'fr' | 'en',
  legalUrl: string,
): void {
  const words = CREDITS_WORDS[lang];
  const ink = dark ? '#EDE6E4' : '#241C19';
  const muted = dark ? '#C8BFB9' : '#6B6259';
  const line = dark ? '#40352F' : '#E6DED6';
  const add = <K extends keyof HTMLElementTagNameMap>(
    to: HTMLElement,
    tag: K,
    css: string,
    text = '',
  ): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag);
    element.style.cssText = css;
    element.textContent = text;
    to.append(element);
    return element;
  };
  const addLink = (to: HTMLElement, text: string, url: string) => {
    const link = add(
      to,
      'a',
      `display:inline-block;padding:4px 0;color:${ink};text-decoration:underline;text-underline-offset:3px;`,
      text,
    );
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  };

  // As wide as the page: a press outside the card falls on the dialog itself.
  const dialog = add(
    parent,
    'dialog',
    'position:fixed;inset:0;box-sizing:border-box;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:16px;border:0;overflow:auto;display:grid;place-items:center;background:rgba(22, 17, 15, 0.5);font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;text-align:start;',
  );
  dialog.lang = lang;
  dialog.setAttribute('aria-label', `OpenAfricaMaps — ${words.title}`);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', ({ target }) => {
    if (target === dialog) dialog.close();
  });

  const card = add(
    dialog,
    'div',
    `box-sizing:border-box;width:100%;max-width:320px;padding:20px;border-radius:16px;background:${dark ? '#241C19' : '#FFFCF7'};color:${ink};`,
  );
  const head = add(card, 'div', 'display:flex;align-items:center;gap:10px;');
  add(head, 'span', 'display:inline-flex;').innerHTML = buildOamSymbolSvg(
    dark,
    28,
  );
  add(head, 'strong', 'font-size:17px;font-weight:600;', 'OpenAfricaMaps');

  const sources = [
    [words.places, `${CREDITS} contributors · ODbL 1.0`, OSM_COPYRIGHT_URL],
    [words.borders, 'OCHA COD-AB · CC BY-IGO', COD_AB_URL],
  ];
  for (const [label, name, url] of sources) {
    const row = add(
      card,
      'div',
      `margin-top:12px;padding-top:12px;border-top:1px solid ${line};`,
    );
    add(row, 'div', `font-size:12px;color:${muted};`, label);
    addLink(row, name, url);
  }

  const foot = add(
    card,
    'div',
    `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding-top:16px;border-top:1px solid ${line};`,
  );
  addLink(foot, words.all, legalUrl);
  const close = add(
    foot,
    'button',
    `min-height:40px;margin:0;padding:0 18px;border:0;border-radius:999px;background:${ink};color:${dark ? '#241C19' : '#FFFCF7'};font:inherit;font-weight:600;cursor:pointer;`,
    words.close,
  );
  close.type = 'button';
  close.autofocus = true;
  close.addEventListener('click', () => dialog.close());

  dialog.showModal();
}

/**
 * MapLibre `IControl` with the credits of the map: the OpenAfricaMaps icon and
 * "© OpenStreetMap", always there. A press opens a window with the sources of
 * the data, and a link to the `/legal` page of the server.
 */
export function createOamAttributionControl(
  client: OamClient,
  opts?: OamAttributionControlOptions,
): OamAttributionControl {
  let theme: OamMapTheme = opts?.theme ?? 'light';
  let lang = opts?.lang ?? 'fr';

  let container: HTMLDivElement | null = null;
  let button: HTMLButtonElement | null = null;
  let icon: HTMLSpanElement | null = null;

  const applyLang = () => {
    if (!button) return;
    // The name read aloud starts with the text shown.
    const label =
      opts?.ariaLabel ??
      `${CREDITS} · OpenAfricaMaps — ${CREDITS_WORDS[lang].title}`;
    button.title = label;
    button.setAttribute('aria-label', label);
  };

  const applyTheme = () => {
    if (!button || !icon) return;
    const dark = isDarkTheme(theme);
    button.style.background = dark
      ? 'rgba(22, 17, 15, 0.86)'
      : 'rgba(255, 252, 247, 0.9)';
    button.style.borderColor = dark
      ? 'rgba(237, 230, 228, 0.16)'
      : 'rgba(36, 28, 25, 0.14)';
    button.style.color = dark ? '#EDE6E4' : '#241C19';
    icon.innerHTML = buildOamSymbolSvg(dark);
  };

  return {
    onAdd(): HTMLElement {
      const box = document.createElement('div');
      container = box;
      box.className = 'maplibregl-ctrl oam-attribution-ctrl';
      box.style.cssText = 'margin:0 10px 10px;';

      button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;box-sizing:border-box;height:30px;margin:0;padding:0 9px 0 5px;border-radius:999px;border:1px solid transparent;backdrop-filter:blur(8px);box-shadow:0 1px 4px rgba(0,0,0,0.16);font:11px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;white-space:nowrap;cursor:pointer;';
      button.addEventListener('click', () =>
        openCreditsWindow(
          box,
          isDarkTheme(theme),
          lang,
          opts?.legalUrl ?? client.legalUrl(),
        ),
      );

      icon = document.createElement('span');
      icon.style.cssText = 'display:inline-flex;flex-shrink:0;';
      button.append(icon, CREDITS);
      box.append(button);
      applyLang();
      applyTheme();
      return box;
    },

    onRemove(): void {
      container?.remove();
      container = button = icon = null;
    },

    setTheme(nextTheme: OamMapTheme): void {
      theme = nextTheme;
      applyTheme();
    },

    setLang(nextLang: 'fr' | 'en'): void {
      lang = nextLang;
      applyLang();
    },
  };
}
