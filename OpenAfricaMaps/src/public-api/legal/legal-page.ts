import { operator } from '../../settings/operator';

export type LegalLanguage = 'fr' | 'en';

const OAM_SYMBOL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="36" height="36" aria-hidden="true"><g transform="translate(-40.53, -40.53) scale(0.26667)"><path d="M4.95 0.962 7.084 3.275Q7.142 3.337 7.159 3.41Q7.176 3.482 7.151 3.564L6.171 6.86Q6.156 6.912 6.126 6.953Q6.095 6.994 6.05 7.024Q6.004 7.054 5.955 7.066Q5.905 7.078 5.851 7.072L1.829 6.625Q1.779 6.62 1.735 6.599Q1.691 6.579 1.654 6.543Q1.618 6.508 1.596 6.465Q1.573 6.422 1.566 6.372L1.033 2.82Q1.026 2.771 1.034 2.725Q1.042 2.678 1.065 2.635Q1.088 2.591 1.122 2.558Q1.156 2.526 1.201 2.505L4.601 0.894Q4.645 0.873 4.692 0.867Q4.738 0.862 4.786 0.871Q4.835 0.88 4.875 0.903Q4.916 0.926 4.95 0.962ZM5.95 4.2Q5.95 3.905 5.836 3.635Q5.781 3.506 5.702 3.389Q5.624 3.273 5.525 3.175Q5.427 3.076 5.311 2.998Q5.194 2.919 5.065 2.864Q4.795 2.75 4.5 2.75Q4.205 2.75 3.935 2.864Q3.806 2.919 3.689 2.998Q3.573 3.076 3.475 3.175Q3.376 3.273 3.298 3.389Q3.219 3.506 3.164 3.635Q3.05 3.905 3.05 4.2Q3.05 4.495 3.164 4.765Q3.219 4.894 3.298 5.011Q3.376 5.127 3.475 5.225Q3.573 5.324 3.689 5.402Q3.806 5.481 3.935 5.536Q4.205 5.65 4.5 5.65Q4.795 5.65 5.065 5.536Q5.194 5.481 5.311 5.402Q5.427 5.324 5.525 5.225Q5.624 5.127 5.702 5.011Q5.781 4.894 5.836 4.765Q5.95 4.495 5.95 4.2Z" transform="translate(115.999 128.388) scale(96.637256)" fill="currentColor"/><path d="M5.6 4.2C5.6 4.808 5.108 5.3 4.5 5.3C3.892 5.3 3.4 4.808 3.4 4.2C3.4 3.592 3.892 3.1 4.5 3.1C5.108 3.1 5.6 3.592 5.6 4.2Z" transform="translate(115.999 128.388) scale(96.637256)" fill="#C4502A"/></g></svg>`;

const STYLE = `
    :root { color-scheme: light dark; --bg: #f4f1ea; --card: #ffffff; --text: #241c19; --muted: #6b6259; --border: #ddd5ca; --accent: #c4502a; }
    @media (prefers-color-scheme: dark) {
      :root { --bg: #16110f; --card: #1f1916; --text: #ede6e4; --muted: #a7a097; --border: #332a25; --accent: #c96a4b; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; background: var(--bg); color: var(--text); line-height: 1.55; padding: 32px 16px; }
    main { max-width: 720px; margin: 0 auto; }
    header { display: flex; align-items: center; gap: 12px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 22px; }
    .sub { margin: 2px 0 0; color: var(--muted); font-size: 14px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 16px 20px; margin-bottom: 12px; }
    .card h2 { margin: 0 0 4px; font-size: 15px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .badge { font-size: 12px; font-weight: 600; color: var(--accent); }
    .card p { margin: 4px 0 0; font-size: 14px; color: var(--muted); }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    footer { margin-top: 24px; font-size: 13px; color: var(--muted); }
`;

interface Source {
  name: string;
  license: string | Record<LegalLanguage, string>;
  text: Record<LegalLanguage, string>;
  link?: string;
}

const SOURCES: Source[] = [
  {
    name: '&copy; OpenStreetMap contributors',
    license: 'ODbL-1.0',
    text: {
      fr: "Données cartographiques, réseaux routiers, localités, rues et points d'intérêt ; limites administratives de quelques pays.",
      en: 'Map data, road networks, localities, streets and points of interest; administrative boundaries of a few countries.',
    },
    link: 'https://www.openstreetmap.org/copyright',
  },
  {
    name: 'OCHA — Common Operational Datasets (COD-AB)',
    license: 'CC-BY-IGO',
    text: {
      fr: 'Limites administratives officielles (régions, départements, communes…). Contours simplifiés par OpenAfricaMaps.',
      en: 'Official administrative boundaries (regions, districts, municipalities…). Outlines simplified by OpenAfricaMaps.',
    },
    link: 'https://data.humdata.org/dashboards/cod',
  },
  {
    name: 'FAO (GAUL 2024) · World Bank',
    license: 'CC-BY-4.0',
    text: {
      fr: 'Limites administratives du Congo (FAO) et du Togo (Banque mondiale). Contours simplifiés par OpenAfricaMaps.',
      en: 'Administrative boundaries of the Congo (FAO) and of Togo (World Bank). Outlines simplified by OpenAfricaMaps.',
    },
    link: 'https://creativecommons.org/licenses/by/4.0/',
  },
  {
    name: 'Overture Maps Foundation',
    license: { fr: 'Par contributeur', en: 'By contributor' },
    text: {
      fr: "Lieux (licences par contributeur, détaillées sur la page d'Overture), lorsque l'exploitant les a importés.",
      en: 'Places (licenses by contributor, listed on the Overture page), when the operator imported them.',
    },
    link: 'https://docs.overturemaps.org/attribution/',
  },
  {
    name: 'Protomaps &amp; Planetiler',
    license: 'BSD-3 / Apache-2.0',
    text: {
      fr: 'Schéma de tuiles vectorielles et outillage PMTiles / OpenMapTiles auto-hébergés.',
      en: 'Vector tile schema and self-hosted PMTiles / OpenMapTiles tools.',
    },
    link: 'https://protomaps.com',
  },
  {
    name: 'OSRM · MapLibre GL JS · Noto Sans',
    license: 'BSD-2 / BSD-3 / SIL OFL 1.1',
    text: {
      fr: "Calcul d'itinéraires (Project OSRM), rendu cartographique vectoriel (MapLibre) et polices multilingues (latin, arabe, éthiopien, tifinagh, n'ko, vaï).",
      en: "Routing (Project OSRM), vector map rendering (MapLibre) and multilingual fonts (Latin, Arabic, Ethiopic, Tifinagh, N'Ko, Vai).",
    },
  },
  {
    name: 'OpenAfricaMaps',
    license: 'Apache-2.0',
    text: {
      fr: "Serveur cartographique et SDK open-source auto-hébergé pour l'Afrique.",
      en: 'Open-source, self-hosted map server and SDK for Africa.',
    },
    link: 'https://github.com/openafricamaps/openafricamaps',
  },
];

const TEXTS = {
  fr: {
    title: 'Licences &amp; Attributions',
    subtitle:
      'Mentions légales des données cartographiques et logiciels open-source',
    operator: 'Exploitant de ce service',
    boundaries: 'Limites administratives, pays par pays',
    footer:
      'Cette page est servie directement par cette instance OpenAfricaMaps afin que les mentions légales restent accessibles en un clic depuis toute carte utilisant le SDK.',
  },
  en: {
    title: 'Licenses &amp; Attributions',
    subtitle: 'Legal notices of the map data and open-source software',
    operator: 'Operator of this service',
    boundaries: 'Administrative boundaries, country by country',
    footer:
      'This page is served by this OpenAfricaMaps installation, so that the legal notices stay one click away from every map that uses the SDK.',
  },
} satisfies Record<LegalLanguage, unknown>;

/** A country of this installation, and what its boundaries ask to mention. */
export interface CountryBoundarySource {
  name: string;
  boundarySource: string | null;
}

/** The legal page, with the operator when the settings name one. */
export function legalPage(
  language: LegalLanguage,
  countries: CountryBoundarySource[] = [],
): string {
  const texts = TEXTS[language];
  return `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>OpenAfricaMaps — ${texts.title}</title>
  <style>${STYLE}</style>
</head>
<body>
  <main>
    <header>
      ${OAM_SYMBOL_SVG}
      <div>
        <h1>OpenAfricaMaps — ${texts.title}</h1>
        <p class="sub">${texts.subtitle}</p>
      </div>
    </header>
${operatorCard(texts.operator)}${SOURCES.map((source) => sourceCard(source, language)).join('')}${countriesCard(texts.boundaries, countries)}
    <footer>${texts.footer}</footer>
  </main>
</body>
</html>`;
}

function operatorCard(title: string): string {
  const who = operator();
  if (!who) return '';
  const contact = who.contact
    ? ` — <a href="${escapeHtml(who.contact.href)}" rel="noopener noreferrer">${escapeHtml(who.contact.text)}</a>`
    : '';
  return `
    <section class="card">
      <h2><span>${title}</span></h2>
      <p>${escapeHtml(who.name)}${contact}</p>
    </section>
`;
}

function countriesCard(
  title: string,
  countries: CountryBoundarySource[],
): string {
  const lines = countries
    .filter((country) => country.boundarySource)
    .map(
      ({ name, boundarySource }) =>
        `<p>${escapeHtml(name)} — ${escapeHtml(boundarySource!)}</p>`,
    );
  if (lines.length === 0) return '';
  return `
    <section class="card">
      <h2><span>${title}</span></h2>
      ${lines.join('\n      ')}
    </section>
`;
}

function sourceCard(source: Source, language: LegalLanguage): string {
  const { name, license, text, link } = source;
  const anchor = link
    ? ` <a href="${link}" rel="noopener noreferrer" target="_blank">${link.replace(/^https:\/\/(www\.)?|\/$/g, '')}</a>`
    : '';
  return `
    <section class="card">
      <h2><span>${name}</span><span class="badge">${typeof license === 'string' ? license : license[language]}</span></h2>
      <p>${text[language]}${anchor}</p>
    </section>
`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
