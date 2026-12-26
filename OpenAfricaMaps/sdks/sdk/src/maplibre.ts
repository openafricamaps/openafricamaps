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
  /** Visual theme of the compact badge (`light` or `dark`). */
  theme?: OamMapTheme;
  /** Override the legal page URL (defaults to `client.legalUrl()`). */
  legalUrl?: string;
  /** Label shown next to the OpenAfricaMaps icon on hover / screen readers. */
  ariaLabel?: string;
  /** Language of its texts, `fr` by default. */
  lang?: 'fr' | 'en';
  /** Writes "© OpenStreetMap · OpenAfricaMaps" next to the icon. */
  showText?: boolean;
  /** Side of the map it is added to, `right` by default. */
  side?: 'left' | 'right';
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

const CREDITS = '© OpenStreetMap · OpenAfricaMaps';
const CREDITS_TEXTS = {
  fr: { label: 'Licences et mentions légales', link: 'Licences & mentions →' },
  en: { label: 'Licences and legal notices', link: 'Licences & notices →' },
};

function buildOamSymbolSvg(dark: boolean): string {
  const frameColor = dark ? '#EDE6E4' : '#241C19';
  const dotColor = dark ? '#C96A4B' : '#C4502A';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="18" height="18" aria-hidden="true"><g transform="translate(-40.53, -40.53) scale(0.26667)"><path d="M4.95 0.962 7.084 3.275Q7.142 3.337 7.159 3.41Q7.176 3.482 7.151 3.564L6.171 6.86Q6.156 6.912 6.126 6.953Q6.095 6.994 6.05 7.024Q6.004 7.054 5.955 7.066Q5.905 7.078 5.851 7.072L1.829 6.625Q1.779 6.62 1.735 6.599Q1.691 6.579 1.654 6.543Q1.618 6.508 1.596 6.465Q1.573 6.422 1.566 6.372L1.033 2.82Q1.026 2.771 1.034 2.725Q1.042 2.678 1.065 2.635Q1.088 2.591 1.122 2.558Q1.156 2.526 1.201 2.505L4.601 0.894Q4.645 0.873 4.692 0.867Q4.738 0.862 4.786 0.871Q4.835 0.88 4.875 0.903Q4.916 0.926 4.95 0.962ZM5.95 4.2Q5.95 3.905 5.836 3.635Q5.781 3.506 5.702 3.389Q5.624 3.273 5.525 3.175Q5.427 3.076 5.311 2.998Q5.194 2.919 5.065 2.864Q4.795 2.75 4.5 2.75Q4.205 2.75 3.935 2.864Q3.806 2.919 3.689 2.998Q3.573 3.076 3.475 3.175Q3.376 3.273 3.298 3.389Q3.219 3.506 3.164 3.635Q3.05 3.905 3.05 4.2Q3.05 4.495 3.164 4.765Q3.219 4.894 3.298 5.011Q3.376 5.127 3.475 5.225Q3.573 5.324 3.689 5.402Q3.806 5.481 3.935 5.536Q4.205 5.65 4.5 5.65Q4.795 5.65 5.065 5.536Q5.194 5.481 5.311 5.402Q5.427 5.324 5.525 5.225Q5.624 5.127 5.702 5.011Q5.781 4.894 5.836 4.765Q5.95 4.495 5.95 4.2Z" transform="translate(115.999 128.388) scale(96.637256)" fill="${frameColor}"/><path d="M5.6 4.2C5.6 4.808 5.108 5.3 4.5 5.3C3.892 5.3 3.4 4.808 3.4 4.2C3.4 3.592 3.892 3.1 4.5 3.1C5.108 3.1 5.6 3.592 5.6 4.2Z" transform="translate(115.999 128.388) scale(96.637256)" fill="${dotColor}"/></g></svg>`;
}

/**
 * Generates ready-to-pass `new maplibregl.Map(...)` options that inject the
 * client API key cleanly on tile and style requests targeting this OAM server.
 *
 * Sets `attributionControl: false` by default so you can pair it with
 * `createOamAttributionControl(client)` for a compact Apple-Maps-style badge
 * with one-click legal attributions.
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

/**
 * Compact MapLibre `IControl` rendering the OpenAfricaMaps icon with a
 * one-click attribution popover and link to the self-hosted `/legal` page
 * (compliant with OpenStreetMap ODbL and OCHA COD-AB guidelines).
 */
export function createOamAttributionControl(
  client: OamClient,
  opts?: OamAttributionControlOptions,
): OamAttributionControl {
  let theme: OamMapTheme = opts?.theme ?? 'light';
  const legalHref = opts?.legalUrl ?? client.legalUrl();
  const showText = opts?.showText ?? false;
  const side = opts?.side ?? 'right';
  let lang = opts?.lang ?? 'fr';

  let container: HTMLDivElement | null = null;
  let button: HTMLButtonElement | null = null;
  let iconHost: HTMLSpanElement | null = null;
  let infoIcon: HTMLSpanElement | null = null;
  let popover: HTMLDivElement | null = null;
  let legalLink: HTMLAnchorElement | null = null;
  let open = false;

  const applyLang = () => {
    const texts = CREDITS_TEXTS[lang];
    // The name read aloud starts with the text shown.
    const label =
      opts?.ariaLabel ??
      `${showText ? CREDITS : 'OpenAfricaMaps'} — ${texts.label}`;
    if (button) {
      button.title = label;
      button.setAttribute('aria-label', label);
    }
    popover?.setAttribute('aria-label', label);
    if (legalLink) legalLink.textContent = texts.link;
  };

  const applyTheme = () => {
    const dark = isDarkTheme(theme);
    if (button) {
      button.style.background = dark
        ? 'rgba(22, 17, 15, 0.86)'
        : 'rgba(255, 252, 247, 0.9)';
      button.style.borderColor = dark
        ? 'rgba(237, 230, 228, 0.16)'
        : 'rgba(36, 28, 25, 0.14)';
      button.style.color = dark ? '#EDE6E4' : '#241C19';
    }
    if (iconHost) {
      iconHost.innerHTML = buildOamSymbolSvg(dark);
    }
    if (infoIcon) {
      infoIcon.style.color = dark ? '#C8BFB9' : '#6B6259';
    }
    if (popover) {
      popover.style.background = dark
        ? 'rgba(22, 17, 15, 0.96)'
        : 'rgba(255, 252, 247, 0.98)';
      popover.style.borderColor = dark
        ? 'rgba(237, 230, 228, 0.18)'
        : 'rgba(36, 28, 25, 0.14)';
      popover.style.color = dark ? '#EDE6E4' : '#241C19';
    }
  };

  const setOpen = (next: boolean) => {
    open = next;
    if (popover) popover.style.display = open ? 'block' : 'none';
    if (button) button.setAttribute('aria-expanded', String(open));
  };

  const onDocClick = (event: MouseEvent) => {
    if (open && container && !container.contains(event.target as Node)) {
      setOpen(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (open && event.key === 'Escape') setOpen(false);
  };

  return {
    onAdd(): HTMLElement {
      container = document.createElement('div');
      container.className = 'maplibregl-ctrl oam-attribution-ctrl';
      container.style.cssText = `position:relative;margin:0 ${side === 'right' ? '10px 10px 0' : '0 10px 10px'};font-family:system-ui,-apple-system,Segoe UI,sans-serif;`;

      button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-expanded', 'false');
      button.style.cssText =
        'display:inline-flex;align-items:center;gap:5px;padding:4px 7px;border-radius:999px;border:1px solid transparent;cursor:pointer;backdrop-filter:blur(8px);box-shadow:0 1px 4px rgba(0,0,0,0.16);line-height:1;';

      iconHost = document.createElement('span');
      iconHost.style.cssText =
        'display:inline-flex;align-items:center;flex-shrink:0;';

      infoIcon = document.createElement('span');
      infoIcon.textContent = 'ⓘ';
      infoIcon.style.cssText = 'font-size:12px;font-weight:600;';

      button.appendChild(iconHost);
      if (showText) {
        const text = document.createElement('span');
        text.textContent = CREDITS;
        text.style.cssText = 'font-size:11px;white-space:nowrap;';
        button.appendChild(text);
      }
      button.appendChild(infoIcon);
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        setOpen(!open);
      });

      popover = document.createElement('div');
      popover.setAttribute('role', 'dialog');
      popover.style.cssText = `display:none;position:absolute;bottom:34px;${side}:0;min-width:230px;padding:10px 12px;border-radius:10px;border:1px solid transparent;box-shadow:0 8px 24px rgba(0,0,0,0.22);font-size:12px;line-height:1.5;z-index:10;`;

      const heading = document.createElement('div');
      heading.textContent = 'OpenAfricaMaps';
      heading.style.cssText = 'font-weight:700;margin-bottom:4px;';

      const osmLine = document.createElement('div');
      const osmLink = document.createElement('a');
      osmLink.href = 'https://www.openstreetmap.org/copyright';
      osmLink.target = '_blank';
      osmLink.rel = 'noopener noreferrer';
      osmLink.textContent = '© OpenStreetMap contributors';
      osmLink.style.cssText = 'color:inherit;text-decoration:underline;';
      osmLine.appendChild(osmLink);

      const sourcesLine = document.createElement('div');
      sourcesLine.textContent = 'OCHA COD-AB';
      sourcesLine.style.cssText = 'opacity:0.78;margin-top:2px;';

      const legalWrap = document.createElement('div');
      legalWrap.style.cssText =
        'margin-top:8px;padding-top:6px;border-top:1px solid rgba(128,128,128,0.25);';
      legalLink = document.createElement('a');
      legalLink.href = legalHref;
      legalLink.target = '_blank';
      legalLink.rel = 'noopener noreferrer';
      legalLink.style.cssText =
        'color:#C4502A;font-weight:600;text-decoration:none;';
      legalWrap.appendChild(legalLink);

      popover.appendChild(heading);
      popover.appendChild(osmLine);
      popover.appendChild(sourcesLine);
      popover.appendChild(legalWrap);

      container.appendChild(popover);
      container.appendChild(button);
      applyLang();
      applyTheme();

      if (typeof document !== 'undefined') {
        document.addEventListener('click', onDocClick);
        document.addEventListener('keydown', onKeyDown);
      }
      return container;
    },

    onRemove(): void {
      if (typeof document !== 'undefined') {
        document.removeEventListener('click', onDocClick);
        document.removeEventListener('keydown', onKeyDown);
      }
      container?.remove();
      container = null;
      button = null;
      iconHost = null;
      infoIcon = null;
      popover = null;
      legalLink = null;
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
