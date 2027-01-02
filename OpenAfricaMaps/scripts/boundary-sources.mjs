/**
 * The countries whose areas do not come from COD-AB, for build-boundaries.mjs:
 *
 * - Algeria, Equatorial Guinea and Congo: COD-AB does not have their latest
 *   regions yet;
 * - Equatorial Guinea, São Tomé and Príncipe and Togo: COD-AB takes them from
 *   GADM or an old GAUL, whose data may not be shared again;
 * - Benin, Cabo Verde, Egypt and Guinea-Bissau: COD-AB takes them from SALB,
 *   which may not allow a commercial use.
 *
 * OpenStreetMap is the only source that is not downloaded. `DZ.geojsonseq` and
 * the others are made with osmium, which the worker image has, from the
 * extracts that the import leaves in `data/extracts/`:
 *
 *     osmium tags-filter algeria-latest.osm.pbf \
 *       r/boundary=administrative r/ref:ONS -o dz.osm.pbf
 *     osmium export dz.osm.pbf -f geojsonseq -x print_record_separator=false \
 *       --geometry-types=polygon -a type,id -o DZ.geojsonseq
 */
import { readFileSync } from 'node:fs';

const CC_BY = {
  licence: 'Creative Commons Attribution 4.0 International (CC BY 4.0)',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
};

const GEOBOUNDARIES =
  'https://www.geoboundaries.org/data/snapshots/64c2d8ecd0fe8481558ab931dbeeb8a5f74353ee79406e3b10576d22fb4e03ed/gbOpen';

const OPENSTREETMAP = {
  source: 'OpenStreetMap',
  publisher: 'OpenStreetMap contributors',
  licence: 'Open Database License 1.0 (ODbL)',
  licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  page: 'https://www.openstreetmap.org/copyright',
  validFrom: '2026-12-31',
  attribution: '© OpenStreetMap contributors (ODbL 1.0)',
};

/** The land only: OpenStreetMap draws some regions up to the end of the waters. */
const land = (iso3) =>
  `${GEOBOUNDARIES}/${iso3}/ADM0/geoBoundaries-${iso3}-ADM0.geojson`;

/** `Nsok Nsomo` in Equatorial Guinea: `GQ-NSOK-NSOMO`. */
const codeOf = (country, name) =>
  `${country}-${name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')}`;

/** An area with the same properties as in the COD-AB files. */
function area(level, geometry, { code, name, lang, others = {}, national }) {
  const properties = {
    [`adm${level}_pcode`]: code,
    [`adm${level}_name`]: name,
    [`adm${level}_srcid`]: national,
    lang,
  };
  Object.entries(others)
    .filter(([, other]) => other)
    .forEach(([language, other], i) => {
      properties[`lang${i + 1}`] = language;
      properties[`adm${level}_name${i + 1}`] = other;
    });
  return { type: 'Feature', properties, geometry };
}

const featuresOf = (file) => JSON.parse(readFileSync(file, 'utf8')).features;

/** The relations of an OpenStreetMap extract that are wanted. */
function readOsm(file, wanted) {
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter(
      ({ properties }) =>
        properties['@type'] === 'relation' && wanted(properties),
    );
}

const atLevel =
  (...levels) =>
  (tags) =>
    tags.boundary === 'administrative' && levels.includes(tags.admin_level);

/** The wilayas, and the communes with their code of the statistics office. */
function readAlgeria([file]) {
  const french = (name) =>
    name.replace(/^(wilaya|commune|daïra)\s+(de\s+|d['’]\s*)?/i, '');
  const arabic = (name) => name?.replace(/^(ولاية|بلدية|دائرة)\s+/, '');
  const read = (level, found, national) =>
    found.map(({ geometry, properties: tags }) => {
      const number = tags[national];
      return area(level, geometry, {
        code: `DZ-${number ?? `R${tags['@id']}`}`,
        name: french(tags['name:fr'] ?? tags.name),
        lang: 'fr',
        others: { ar: arabic(tags['name:ar']) },
        national: number,
      });
    });
  const wilayas = readOsm(file, atLevel('4'));
  // A few communes have their code but not the other tags, or are only there as
  // the district (daïra) that has the same outline.
  const communes = readOsm(
    file,
    (tags) => tags['ref:ONS'] || atLevel('8')(tags),
  );
  const isCommune = ({ properties }) => properties.admin_level === '8';
  const codes = new Set(
    communes.filter(isCommune).map((f) => f.properties['ref:ONS']),
  );
  return {
    1: read(1, wilayas, 'ref'),
    2: read(
      2,
      communes.filter(
        (f) => isCommune(f) || !codes.has(f.properties['ref:ONS']),
      ),
      'ref:ONS',
    ),
  };
}

/** The areas that have an ISO 3166-2 code. */
const readIsoAreas = (file, lang, levels, nameOf = (tags) => tags.name) =>
  readOsm(file, (tags) => tags['ISO3166-2'] && atLevel(...levels)(tags)).map(
    ({ geometry, properties: tags }) =>
      area(1, geometry, {
        code: tags['ISO3166-2'],
        name: nameOf(tags),
        lang,
        others: { ar: lang === 'en' && tags['name:ar'] },
      }),
  );

const readBenin = ([file]) => {
  const nameOf = (tags) => tags['name:fr'] ?? tags.name;
  return {
    1: readIsoAreas(file, 'fr', ['4'], nameOf),
    2: readOsm(file, atLevel('6')).map(({ geometry, properties: tags }) => {
      const name = nameOf(tags);
      return area(2, geometry, { code: codeOf('BJ', name), name, lang: 'fr' });
    }),
  };
};

const readCaboVerde = ([file]) => ({ 1: readIsoAreas(file, 'pt', ['6']) });

/** OpenStreetMap writes them in many ways in English. */
// prettier-ignore
const EGYPT_NAMES = {
  'EG-ALX': 'Alexandria', 'EG-ASN': 'Aswan', 'EG-AST': 'Asyut',
  'EG-BA': 'Red Sea', 'EG-BH': 'Beheira', 'EG-BNS': 'Beni Suef',
  'EG-C': 'Cairo', 'EG-DK': 'Dakahlia', 'EG-DT': 'Damietta',
  'EG-FYM': 'Faiyum', 'EG-GH': 'Gharbia', 'EG-GZ': 'Giza',
  'EG-IS': 'Ismailia', 'EG-JS': 'South Sinai', 'EG-KB': 'Qalyubia',
  'EG-KFS': 'Kafr El Sheikh', 'EG-KN': 'Qena', 'EG-LX': 'Luxor',
  'EG-MN': 'Minya', 'EG-MNF': 'Monufia', 'EG-MT': 'Matrouh',
  'EG-PTS': 'Port Said', 'EG-SHG': 'Sohag', 'EG-SHR': 'Sharqia',
  'EG-SIN': 'North Sinai', 'EG-SUZ': 'Suez', 'EG-WAD': 'New Valley',
};

const readEgypt = ([file]) => ({
  1: readIsoAreas(
    file,
    'en',
    ['4'],
    (tags) => EGYPT_NAMES[tags['ISO3166-2']] ?? tags['name:en'],
  ),
});

/** The regions with the city of Bissau, and their sectors. */
const readGuineaBissau = ([file]) => {
  const short = (tags) =>
    tags.name.replace(/^(Região|Sector)( autónomo)? de /, '');
  const regions = readIsoAreas(file, 'pt', ['3', '4'], short).filter(
    // The three provinces above the regions.
    ({ properties }) => !/^GW-[LNS]$/.test(properties.adm1_pcode),
  );
  const sectors = readOsm(file, atLevel('6')).map(
    ({ geometry, properties: tags }) => {
      const name = short(tags);
      return area(2, geometry, { code: codeOf('GW', name), name, lang: 'pt' });
    },
  );
  return { 1: regions, 2: sectors };
};

/** The provinces, and the districts that OpenStreetMap has. */
function readEquatorialGuinea([file]) {
  const districts = readOsm(file, atLevel('5', '6'))
    // An island of the district of Cogo.
    .filter(({ properties }) => properties.name !== 'Elobey Grande')
    .map(({ geometry, properties: tags }) => {
      const name = tags.name.replace(/^Distrito de /, '');
      return area(2, geometry, { code: codeOf('GQ', name), name, lang: 'es' });
    });
  return { 1: readIsoAreas(file, 'es', ['4']), 2: districts };
}

// prettier-ignore
const CONGO_DEPARTMENTS = {
  'Bouenza': 'CG-11', 'Brazzaville': 'CG-BZV', 'Cuvette': 'CG-8',
  'Cuvette-Ouest': 'CG-15', 'Kouilou': 'CG-5', 'Lékoumou': 'CG-2',
  'Likouala': 'CG-7', 'Niari': 'CG-9', 'Plateaux': 'CG-14',
  'Pointe-Noire': 'CG-16', 'Pool': 'CG-12', 'Sangha': 'CG-13',
  // Created on 8 October 2024. They have no ISO code yet.
  'Congo-Oubangui': 'CG-CO', 'Djoué-Léfini': 'CG-DL', 'Nkéni-Alima': 'CG-NA',
};

/**
 * The districts that are in another department than the one GAUL gives. Those of
 * Bokoma and Odziba, just created, are still in the ones they come from.
 */
// prettier-ignore
const CONGO_MOVED = {
  'Liranga': 'Congo-Oubangui', 'Loukoléla': 'Congo-Oubangui',
  'Mossaka': 'Congo-Oubangui',
  'Ignié': 'Djoué-Léfini', 'Kimba': 'Djoué-Léfini', 'Mayama': 'Djoué-Léfini',
  'Ngabé': 'Djoué-Léfini', 'Vindza': 'Djoué-Léfini',
  'Abala': 'Nkéni-Alima', 'Allembé': 'Nkéni-Alima', 'Gamboma': 'Nkéni-Alima',
  'Makotimpoko': 'Nkéni-Alima', 'Ollombo': 'Nkéni-Alima',
  'Ongogni': 'Nkéni-Alima',
  'Tchiamba-Nzassi': 'Pointe-Noire',
};

/** GAUL writes these names without their accents, or wrongly. */
// prettier-ignore
const CONGO_NAMES = {
  'Lekoumou': 'Lékoumou', 'Point-Noire': 'Pointe-Noire',
  'Allembe': 'Allembé', 'Banba': 'Banda', 'Betou': 'Bétou',
  'Bouanila': 'Bouanéla', 'Divenie': 'Divénié', 'Enyelle': 'Enyellé',
  'Epena': 'Épéna', 'Goma-Tsetse': 'Goma Tsé-Tsé', 'Ignie': 'Ignié',
  'Kakameoka': 'Kakamoéka', 'Kelle': 'Kellé', 'Kingoue': 'Kingoué',
  'Lekana': 'Lékana', 'Londela-Kayes': 'Londéla-Kayes',
  'Loukolela': 'Loukoléla', 'Mayeye': 'Mayéyé',
  'Mbandza-Ndounga': 'Mbanza-Ndounga', 'Mokeko': 'Mokéko', 'Ngabe': 'Ngabé',
  'Sembe': 'Sembé', 'Souanke': 'Souanké',
};

/** The districts of GAUL, in the 15 departments. */
function readCongo([file]) {
  const written = (name) => CONGO_NAMES[name] ?? name;
  return {
    2: featuresOf(file).map(({ geometry, properties }) => {
      const name = written(properties.gaul2_name);
      const department = CONGO_MOVED[name] ?? written(properties.gaul1_name);
      const district = area(2, geometry, {
        code: codeOf('CG', name),
        name,
        lang: 'fr',
      });
      district.properties.adm1_pcode = CONGO_DEPARTMENTS[department];
      district.properties.adm1_name = department;
      return district;
    }),
  };
}

/** The six districts and the autonomous region of Príncipe. */
const readSaoTome = ([file]) => ({ 1: readIsoAreas(file, 'pt', ['4', '6']) });

// prettier-ignore
const TOGO_REGIONS = {
  'Centrale': 'TG-C', 'Kara': 'TG-K', 'Maritime': 'TG-M', 'Plateaux': 'TG-P',
  'Savanes': 'TG-S',
};

const readTogo = ([file]) => ({
  2: featuresOf(file).map(({ geometry, properties }) => {
    const name = properties.shapeName;
    const prefecture = area(2, geometry, {
      code: codeOf('TG', name),
      name,
      lang: 'fr',
    });
    prefecture.properties.adm1_pcode = TOGO_REGIONS[properties.NAM_1];
    prefecture.properties.adm1_name = properties.NAM_1;
    return prefecture;
  }),
});

/**
 * Countries whose lower levels in COD-AB are out of date: the last level kept.
 * Chad has 120 departments since July 2024, and COD-AB still has the former 70.
 */
export const LAST_LEVEL = { TD: 1 };

/**
 * By country: what its file says of the source, the files to read, and `read`,
 * which gives the areas of levels 1 and 2. When level 1 is missing, the areas of
 * level 2 say in which one they are. `clip` is the outline to cut them with.
 */
export const OTHER_SOURCES = {
  BJ: {
    name: 'Benin',
    about: OPENSTREETMAP,
    files: { 'BJ.geojsonseq': null },
    read: readBenin,
  },
  CG: {
    name: 'Congo',
    about: {
      source: 'GAUL 2024 (FAO)',
      publisher:
        'FAO. 2024. Global Administrative Unit Layers (GAUL). https://data.apps.fao.org/?lang=en',
      ...CC_BY,
      page: 'https://data.apps.fao.org/catalog/dataset/b0634117-37c0-4125-ad87-89cb9aec4eea',
      validFrom: '2024-10-08',
      attribution:
        'FAO, Global Administrative Unit Layers 2024 (CC BY 4.0); districts grouped into the 15 departments of October 2024 by OpenAfricaMaps',
    },
    files: {
      'cg-districts.json':
        'https://data.apps.fao.org/map/gsrv/gsrv1/gaul/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=gaul:g2024_2023_2&outputFormat=application/json&srsName=EPSG:4326&cql_filter=iso3_code%3D%27COG%27',
    },
    read: readCongo,
  },
  CV: {
    name: 'Cabo Verde',
    about: OPENSTREETMAP,
    files: { 'CV.geojsonseq': null },
    read: readCaboVerde,
  },
  DZ: {
    name: 'Algeria',
    about: OPENSTREETMAP,
    files: { 'DZ.geojsonseq': null },
    read: readAlgeria,
  },
  EG: {
    name: 'Egypt',
    about: OPENSTREETMAP,
    files: { 'EG.geojsonseq': null, 'eg-land.json': land('EGY') },
    clip: 'eg-land.json',
    read: readEgypt,
  },
  GQ: {
    name: 'Equatorial Guinea',
    about: OPENSTREETMAP,
    files: { 'GQ.geojsonseq': null },
    read: readEquatorialGuinea,
  },
  GW: {
    name: 'Guinea-Bissau',
    about: OPENSTREETMAP,
    files: { 'GW.geojsonseq': null, 'gw-land.json': land('GNB') },
    clip: 'gw-land.json',
    read: readGuineaBissau,
  },
  ST: {
    name: 'Sao Tome and Principe',
    about: OPENSTREETMAP,
    files: { 'ST.geojsonseq': null },
    read: readSaoTome,
  },
  TG: {
    name: 'Togo',
    about: {
      source: 'geoBoundaries',
      publisher: 'World Bank Official Boundaries, October 2026',
      ...CC_BY,
      page: 'https://datacatalog.worldbank.org/search/dataset/0038272/world-bank-official-boundaries',
      validFrom: '2026-10-01',
      attribution: 'World Bank, via geoBoundaries (CC BY 4.0)',
    },
    files: {
      'tg-prefectures.json': `${GEOBOUNDARIES}/TGO/ADM2/geoBoundaries-TGO-ADM2.geojson`,
    },
    read: readTogo,
  },
};
