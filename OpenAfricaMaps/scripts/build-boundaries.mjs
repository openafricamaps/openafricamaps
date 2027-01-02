/**
 * Builds one GeoJSON file per country with its administrative areas, from the
 * official COD-AB boundaries published by OCHA on HDX, and from other sources
 * for nine countries (see boundary-sources.mjs):
 *
 *     node scripts/build-boundaries.mjs             # the 54 countries
 *     node scripts/build-boundaries.mjs ML SN       # some of them
 *
 * For the maintainers only, when a country changes its areas. The files go to
 * `data/boundaries/`, where the import of this installation reads them before
 * those that are published. The sources to mention go to the wiki. To publish
 * the files: compress each one (`ml.geojson.gz`) and attach them to the
 * `boundaries` release on GitHub.
 *
 * What is already in `data/tmp/cod-ab/` (`ML.zip` and `ML.json`) is used
 * again; delete it to download the latest archives.
 *
 * The outlines are simplified to 5 metres with mapshaper, which keeps the
 * borders shared by two areas identical. `MAPSHAPER_BIN` is the path of its
 * `bin/mapshaper` file when it is already installed; `npx` gets it otherwise.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { LEVEL_NAMES, OWN_KIND } from './boundary-levels.mjs';
import { LAST_LEVEL, OTHER_SOURCES } from './boundary-sources.mjs';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const ARCHIVES = process.env.OAM_COD_AB_DIR ?? at('data/tmp/cod-ab');
const OUTPUT = process.env.OAM_BOUNDARIES_DIR ?? at('data/boundaries');
/** Publishers whose name has a mistake on HDX. */
const SPELLING = {
  'Bureau National de Gestion des Risuqes et Catastrphe (BNGRC)':
    'Bureau National de Gestion des Risques et des Catastrophes (BNGRC)',
  'INE- Instituto Nacional de Estatisca':
    'INE - Instituto Nacional de Estatística',
};
const SOURCES = at('docs/wiki/Sources-des-limites.md');

const MAPSHAPER = 'mapshaper@0.8.41';
const TOLERANCE_METERS = 5;
/** Degrees: about one metre. */
const PRECISION = 0.00001;
const MAX_LEVEL = 4;

/** ISO 3166-1 alpha-2: alpha-3. */
// prettier-ignore
const COUNTRIES = {
  AO: 'ago', BF: 'bfa', BI: 'bdi', BJ: 'ben', BW: 'bwa', CD: 'cod',
  CF: 'caf', CG: 'cog', CI: 'civ', CM: 'cmr', CV: 'cpv', DJ: 'dji',
  DZ: 'dza', EG: 'egy', ER: 'eri', ET: 'eth', GA: 'gab', GH: 'gha',
  GM: 'gmb', GN: 'gin', GQ: 'gnq', GW: 'gnb', KE: 'ken', KM: 'com',
  LR: 'lbr', LS: 'lso', LY: 'lby', MA: 'mar', MG: 'mdg', ML: 'mli',
  MR: 'mrt', MU: 'mus', MW: 'mwi', MZ: 'moz', NA: 'nam', NE: 'ner',
  NG: 'nga', RW: 'rwa', SC: 'syc', SD: 'sdn', SL: 'sle', SN: 'sen',
  SO: 'som', SS: 'ssd', ST: 'stp', SZ: 'swz', TD: 'tcd', TG: 'tgo',
  TN: 'tun', TZ: 'tza', UG: 'uga', ZA: 'zaf', ZM: 'zmb', ZW: 'zwe',
};

/** What HDX says of the dataset of a country. Its site is often silent. */
async function findDataset(iso3) {
  const url = `https://data.humdata.org/api/3/action/package_show?id=cod-ab-${iso3}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { result } = await response.json();
      const archive = result.resources.find(
        (r) => r.format.toUpperCase() === 'GEOJSON' && r.url.endsWith('.zip'),
      );
      if (!archive) throw new Error('no GeoJSON archive');
      return {
        archive: archive.url,
        publisher: result.dataset_source.trim().replace(/\s+/g, ' '),
        licence: result.license_title,
        page: `https://data.humdata.org/dataset/cod-ab-${iso3}`,
      };
    } catch (error) {
      if (attempt === 5) throw new Error(`HDX: ${error.message}`);
    }
  }
}

async function download(url, file) {
  if (existsSync(file)) return;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(900_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      writeFileSync(`${file}.part`, Buffer.from(await response.arrayBuffer()));
      renameSync(`${file}.part`, file);
      return;
    } catch (error) {
      if (attempt === 5) throw new Error(`download: ${error.message}`);
    }
  }
}

/** Writes the `adminN.geojson` of an archive to `folder`; gives their levels. */
function extractLevels(archive, folder, lastLevel) {
  const zip = readFileSync(archive);
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end < 0) throw new Error(`${archive} is not a complete zip file`);
  const levels = [];
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    const header = zip.readUInt32LE(at + 42);
    const level = Number(name.match(/admin(\d)\.geojson$/i)?.[1] ?? NaN);
    if (level <= lastLevel) {
      const start =
        header +
        30 +
        zip.readUInt16LE(header + 26) +
        zip.readUInt16LE(header + 28);
      const data = zip.subarray(start, start + size);
      writeFileSync(
        join(folder, `${level}.json`),
        method === 0 ? data : inflateRawSync(data),
      );
      levels.push(level);
    }
    at +=
      46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return levels.sort();
}

function mapshaper(folder, ...args) {
  const bin = process.env.MAPSHAPER_BIN;
  const run = bin
    ? spawnSync(process.execPath, [bin, ...args], { cwd: folder })
    : spawnSync(`npx --yes ${MAPSHAPER} ${args.join(' ')}`, {
        cwd: folder,
        shell: true,
      });
  if (run.status !== 0) throw new Error(`mapshaper: ${run.stderr}`);
}

/** Simplifies all the levels together, so that their common borders stay so. */
function simplify(folder, levels) {
  mkdirSync(join(folder, 'out'));
  // Rounding can make an outline cross itself: it comes before the cleaning.
  // prettier-ignore
  mapshaper(
    folder,
    '-i', ...levels.map((level) => `${level}.json`), 'combine-files',
    '-simplify', 'dp', `interval=${TOLERANCE_METERS}`, 'keep-shapes',
    '-snap', `precision=${PRECISION}`, 'target=*',
    '-clean', 'allow-overlaps', 'target=*',
    '-snap', `precision=${PRECISION}`, 'target=*',
    '-clean', 'allow-overlaps', 'target=*',
    '-o', 'out/', 'format=geojson', `precision=${PRECISION}`,
  );
}

/** Writes the levels of a country from another source than COD-AB. */
function writeLevels(folder, { name, read, clip }, files, iso3) {
  const areas = read(files);
  const write = (level, features) =>
    writeFileSync(
      join(folder, `${level}.json`),
      JSON.stringify({ type: 'FeatureCollection', features }),
    );
  const load = (file) =>
    JSON.parse(readFileSync(join(folder, file), 'utf8')).features;

  if (areas[1]) {
    write(1, areas[1]);
    // A new region can still be inside the outline of the one it comes from.
    // prettier-ignore
    mapshaper(
      folder,
      '-i', '1.json', '-clean', 'overlap-rule=min-area',
      '-o', '1.json', 'force', 'format=geojson',
    );
  } else {
    write(2, areas[2]);
    // prettier-ignore
    mapshaper(
      folder,
      '-i', '2.json', '-dissolve', 'adm1_pcode', 'copy-fields=adm1_name,lang',
      '-o', '1.json', 'format=geojson',
    );
  }
  if (areas[1] && areas[2]) {
    write(2, areas[2]);
    // The region of an area is the one around a point inside it. Those that
    // have none are in a neighbouring country.
    // prettier-ignore
    mapshaper(
      folder,
      '-i', '2.json', '-points', 'inner',
      '-join', '1.json', 'fields=adm1_pcode',
      '-o', 'points.json', 'format=geojson',
    );
    const regions = load('points.json').map((f) => f.properties.adm1_pcode);
    if (regions.length !== areas[2].length) {
      throw new Error('some areas have no point inside');
    }
    areas[2].forEach((f, i) => (f.properties.adm1_pcode = regions[i]));
    write(
      2,
      areas[2].filter((f) => f.properties.adm1_pcode),
    );
  }
  if (clip) {
    for (const file of areas[2] ? ['1.json', '2.json'] : ['1.json']) {
      // prettier-ignore
      mapshaper(
        folder,
        '-i', file, '-clip', join(ARCHIVES, clip), '-clean',
        '-o', file, 'force', 'format=geojson',
      );
    }
  }

  // prettier-ignore
  mapshaper(folder, '-i', '1.json', '-dissolve', '-o', '0.json', 'format=geojson');
  const outline = JSON.parse(readFileSync(join(folder, '0.json'), 'utf8'));
  const geometry = outline.features?.[0].geometry ?? outline.geometries[0];
  const properties = { adm0_pcode: iso3.toUpperCase(), adm0_name: name };
  write(0, [{ type: 'Feature', properties, geometry }]);
  return areas[2] ? [0, 1, 2] : [0, 1];
}

const text = (value) =>
  value === null || value === undefined
    ? ''
    : String(value).trim().replace(/\s+/g, ' ');

/**
 * The name of an area, and its other names by language. English names (Timbuktu)
 * give way to the French, Portuguese or Spanish one when the source has it.
 */
function namesOf(properties, level) {
  const main = text(properties[`adm${level}_name`]);
  const names = {};
  if (main) names[text(properties.lang) || 'en'] = main;
  for (const i of [1, 2, 3]) {
    const language = text(properties[`lang${i}`]);
    const name = text(properties[`adm${level}_name${i}`]);
    if (language && name) names[language] ??= name;
  }
  const local = properties.lang === 'en' && (names.fr ?? names.pt ?? names.es);
  const name = local || main;
  const others = Object.entries(names).filter(([, other]) => other !== name);
  return { name, names: Object.fromEntries(others) };
}

/** The areas of a level; the country itself for level 0. */
function readLevel(folder, level, iso3) {
  const { features } = JSON.parse(
    readFileSync(join(folder, 'out', `${level}.json`), 'utf8'),
  );
  const areas = [];
  for (const { properties, geometry } of features) {
    const code = text(properties[`adm${level}_pcode`]);
    const { name, names } = namesOf(properties, level);
    if (!code || !name || !geometry) {
      console.warn(`  level ${level}: ${code || name || '?'} left out`);
      continue;
    }
    // Some countries also have disputed territories at level 0.
    if (level === 0 && features.length > 1 && code !== iso3.toUpperCase()) {
      console.warn(`  level 0: ${code} ${name} left out`);
      continue;
    }
    const parent = level > 1 ? text(properties[`adm${level - 1}_pcode`]) : null;
    // Where a country does not have this level, the area above is repeated.
    if (code === parent) continue;
    const national = text(properties[`adm${level}_srcid`]);
    areas.push({
      type: 'Feature',
      properties: {
        level,
        code,
        parent,
        name,
        ...(OWN_KIND[code] && { localType: OWN_KIND[code] }),
        ...(Object.keys(names).length > 0 && { names }),
        ...(level > 0 && national && { nationalCode: national }),
      },
      geometry,
    });
  }
  const from = text(features[0]?.properties.valid_from);
  return { areas, from };
}

/** Another source than COD-AB: its areas and what the file says of it. */
async function fromOther(code, folder) {
  const other = OTHER_SOURCES[code];
  const files = [];
  for (const [name, url] of Object.entries(other.files)) {
    const file = join(ARCHIVES, name);
    if (url) await download(url, file);
    else if (!existsSync(file)) {
      throw new Error(`${file} is missing (see boundary-sources.mjs)`);
    }
    files.push(file);
  }
  const levels = writeLevels(folder, other, files, COUNTRIES[code]);
  return { levels, about: other.about };
}

async function fromCodAb(code, folder) {
  const iso3 = COUNTRIES[code];
  const archive = join(ARCHIVES, `${code}.zip`);
  const about = join(ARCHIVES, `${code}.json`);
  if (!existsSync(archive) || !existsSync(about)) {
    const found = await findDataset(iso3);
    await download(found.archive, archive);
    writeFileSync(about, JSON.stringify(found, null, 2));
  }
  const { licence, page, ...official } = JSON.parse(
    readFileSync(about, 'utf8'),
  );
  const publisher = SPELLING[official.publisher] ?? official.publisher;
  return {
    levels: extractLevels(archive, folder, LAST_LEVEL[code] ?? MAX_LEVEL),
    about: {
      source: 'COD-AB (OCHA)',
      publisher,
      licence,
      licenceUrl: 'https://creativecommons.org/licenses/by/3.0/igo/',
      page,
      attribution: `${publisher}, via COD-AB of OCHA (CC BY-IGO)`,
    },
  };
}

async function build(code) {
  const folder = mkdtempSync(join(tmpdir(), `oam-${code}-`));
  try {
    const { levels, about } = OTHER_SOURCES[code]
      ? await fromOther(code, folder)
      : await fromCodAb(code, folder);
    simplify(folder, levels);
    const read = levels.map((level) =>
      readLevel(folder, level, COUNTRIES[code]),
    );
    const { validFrom = read[0].from || null, attribution, ...source } = about;
    const names = LEVEL_NAMES[code];
    if (names.length !== levels.length - 1) {
      throw new Error(`${names.length} level names for ${levels.length - 1}`);
    }
    const head = {
      country: code,
      ...source,
      validFrom,
      attribution,
      changes: `Outlines simplified to ${TOLERANCE_METERS} metres by OpenAfricaMaps`,
      levels: Object.fromEntries(
        names.map(([singular, plural], i) => [i + 1, { singular, plural }]),
      ),
    };
    // One area a line: the changes between two versions stay readable.
    const areas = read.flatMap((level) => level.areas);
    const file = join(OUTPUT, `${code.toLowerCase()}.geojson`);
    writeFileSync(
      file,
      `{"type":"FeatureCollection","openafricamaps":${JSON.stringify(head)},"features":[\n` +
        `${areas.map((area) => JSON.stringify(area)).join(',\n')}\n]}\n`,
    );
    const counts = levels.map((level, i) => `${level}:${read[i].areas.length}`);
    console.log(`${code} ${counts.join(' ')}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** What the people who use the files have to mention, country by country. */
function writeSources() {
  const countryName = new Intl.DisplayNames('fr', { type: 'region' });
  const rows = readdirSync(OUTPUT)
    .filter((file) => file.endsWith('.geojson'))
    .map((file) => {
      const [line] = readFileSync(join(OUTPUT, file), 'utf8').split('\n', 1);
      const about = JSON.parse(`${line}]}`).openafricamaps;
      const date = about.validFrom?.slice(0, 10) ?? 'non précisée';
      const name = countryName.of(about.country);
      return `| ${name} | ${date} | [${about.attribution}](${about.page}) | [${about.licence}](${about.licenceUrl}) |`;
    })
    .sort((a, b) => a.localeCompare(b, 'fr'));
  writeFileSync(
    SOURCES,
    `<!-- Écrit par scripts/build-boundaries.mjs : ne pas corriger à la main. -->

# Sources des limites

Les régions, cercles et communes viennent d'organismes qui demandent d'être cités. Votre installation le fait déjà, à l'adresse \`/legal\`. Si vous utilisez ces données ailleurs (un rapport, une carte imprimée, un autre site), copiez cette phrase :

> Limites administratives : OCHA (COD-AB) et les services nationaux, CC BY-IGO ; © les contributeurs d'OpenStreetMap, ODbL ; FAO (GAUL 2024) et Banque mondiale, CC BY 4.0. Contours simplifiés par OpenAfricaMaps.

Pour un seul pays, sa ligne suffit, avec « Contours simplifiés par OpenAfricaMaps ». Les fichiers qui viennent d'OpenStreetMap restent sous ODbL, même modifiés.

Toutes ces licences permettent un usage commercial. Un pays dont la source ne le permet pas clairement, ou n'est plus à jour, est pris ailleurs ou réduit aux niveaux sûrs. À savoir :

- **Tchad** : les 23 provinces seulement. Les départements ont changé en 2024 et aucune source libre n'a encore les nouveaux.
- **Maroc** : 10 régions sur 12. Le fichier des Nations unies ne contient pas le Sahara occidental.
- **Algérie** : il manque la commune de Birtouta, dont le contour est abîmé dans OpenStreetMap.
- **Guinée équatoriale** : 15 districts sur 19. **Congo** : 89 districts, sans Bokoma ni Odziba.
- **Cap-Vert, Égypte, São Tomé-et-Príncipe** : un seul niveau.

| Pays | Date | Source | Licence |
|---|---|---|---|
${rows.join('\n')}
`,
  );
}

const asked = process.argv.slice(2).map((code) => code.toUpperCase());
const unknown = asked.filter((code) => !COUNTRIES[code]);
if (unknown.length > 0) {
  console.error(`Unknown country: ${unknown.join(', ')}`);
  process.exit(1);
}
mkdirSync(ARCHIVES, { recursive: true });
mkdirSync(OUTPUT, { recursive: true });
for (const code of asked.length > 0 ? asked : Object.keys(COUNTRIES)) {
  try {
    await build(code);
  } catch (error) {
    console.error(`${code} FAILED ${error.message}`);
    process.exitCode = 1;
  }
}
writeSources();
