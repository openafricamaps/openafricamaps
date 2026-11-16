/**
 * The 54 African countries and where their OpenStreetMap extract lives.
 *
 * `geofabrik` is the path under https://download.geofabrik.de/ (checked
 * against the Africa index on 2026-11-16). It cannot be derived from the ISO
 * code: Côte d'Ivoire is "ivory-coast", and Senegal and The Gambia share one
 * file. Countries sharing an extract download it once (see `extract.ts`); each
 * import keeps only what lies inside its own boundary.
 */
export interface AfricanCountry {
  /** ISO 3166-1 alpha-2. */
  code: string;
  /** ISO 3166-1 alpha-3: key of the COD-AB boundary datasets. */
  iso3: string;
  name: string;
  nameFr: string;
  geofabrik: string;
}

export const AFRICAN_COUNTRIES: readonly AfricanCountry[] = [
  {
    code: 'DZ',
    iso3: 'DZA',
    name: 'Algeria',
    nameFr: 'Algérie',
    geofabrik: 'africa/algeria',
  },
  {
    code: 'AO',
    iso3: 'AGO',
    name: 'Angola',
    nameFr: 'Angola',
    geofabrik: 'africa/angola',
  },
  {
    code: 'BJ',
    iso3: 'BEN',
    name: 'Benin',
    nameFr: 'Bénin',
    geofabrik: 'africa/benin',
  },
  {
    code: 'BW',
    iso3: 'BWA',
    name: 'Botswana',
    nameFr: 'Botswana',
    geofabrik: 'africa/botswana',
  },
  {
    code: 'BF',
    iso3: 'BFA',
    name: 'Burkina Faso',
    nameFr: 'Burkina Faso',
    geofabrik: 'africa/burkina-faso',
  },
  {
    code: 'BI',
    iso3: 'BDI',
    name: 'Burundi',
    nameFr: 'Burundi',
    geofabrik: 'africa/burundi',
  },
  {
    code: 'CV',
    iso3: 'CPV',
    name: 'Cabo Verde',
    nameFr: 'Cap-Vert',
    geofabrik: 'africa/cape-verde',
  },
  {
    code: 'CM',
    iso3: 'CMR',
    name: 'Cameroon',
    nameFr: 'Cameroun',
    geofabrik: 'africa/cameroon',
  },
  {
    code: 'CF',
    iso3: 'CAF',
    name: 'Central African Republic',
    nameFr: 'République centrafricaine',
    geofabrik: 'africa/central-african-republic',
  },
  {
    code: 'TD',
    iso3: 'TCD',
    name: 'Chad',
    nameFr: 'Tchad',
    geofabrik: 'africa/chad',
  },
  {
    code: 'KM',
    iso3: 'COM',
    name: 'Comoros',
    nameFr: 'Comores',
    geofabrik: 'africa/comores',
  },
  {
    code: 'CG',
    iso3: 'COG',
    name: 'Congo',
    nameFr: 'Congo',
    geofabrik: 'africa/congo-brazzaville',
  },
  {
    code: 'CD',
    iso3: 'COD',
    name: 'DR Congo',
    nameFr: 'RD Congo',
    geofabrik: 'africa/congo-democratic-republic',
  },
  {
    code: 'CI',
    iso3: 'CIV',
    name: "Côte d'Ivoire",
    nameFr: "Côte d'Ivoire",
    geofabrik: 'africa/ivory-coast',
  },
  {
    code: 'DJ',
    iso3: 'DJI',
    name: 'Djibouti',
    nameFr: 'Djibouti',
    geofabrik: 'africa/djibouti',
  },
  {
    code: 'EG',
    iso3: 'EGY',
    name: 'Egypt',
    nameFr: 'Égypte',
    geofabrik: 'africa/egypt',
  },
  {
    code: 'GQ',
    iso3: 'GNQ',
    name: 'Equatorial Guinea',
    nameFr: 'Guinée équatoriale',
    geofabrik: 'africa/equatorial-guinea',
  },
  {
    code: 'ER',
    iso3: 'ERI',
    name: 'Eritrea',
    nameFr: 'Érythrée',
    geofabrik: 'africa/eritrea',
  },
  {
    code: 'SZ',
    iso3: 'SWZ',
    name: 'Eswatini',
    nameFr: 'Eswatini',
    geofabrik: 'africa/swaziland',
  },
  {
    code: 'ET',
    iso3: 'ETH',
    name: 'Ethiopia',
    nameFr: 'Éthiopie',
    geofabrik: 'africa/ethiopia',
  },
  {
    code: 'GA',
    iso3: 'GAB',
    name: 'Gabon',
    nameFr: 'Gabon',
    geofabrik: 'africa/gabon',
  },
  {
    code: 'GM',
    iso3: 'GMB',
    name: 'The Gambia',
    nameFr: 'Gambie',
    geofabrik: 'africa/senegal-and-gambia',
  },
  {
    code: 'GH',
    iso3: 'GHA',
    name: 'Ghana',
    nameFr: 'Ghana',
    geofabrik: 'africa/ghana',
  },
  {
    code: 'GN',
    iso3: 'GIN',
    name: 'Guinea',
    nameFr: 'Guinée',
    geofabrik: 'africa/guinea',
  },
  {
    code: 'GW',
    iso3: 'GNB',
    name: 'Guinea-Bissau',
    nameFr: 'Guinée-Bissau',
    geofabrik: 'africa/guinea-bissau',
  },
  {
    code: 'KE',
    iso3: 'KEN',
    name: 'Kenya',
    nameFr: 'Kenya',
    geofabrik: 'africa/kenya',
  },
  {
    code: 'LS',
    iso3: 'LSO',
    name: 'Lesotho',
    nameFr: 'Lesotho',
    geofabrik: 'africa/lesotho',
  },
  {
    code: 'LR',
    iso3: 'LBR',
    name: 'Liberia',
    nameFr: 'Liberia',
    geofabrik: 'africa/liberia',
  },
  {
    code: 'LY',
    iso3: 'LBY',
    name: 'Libya',
    nameFr: 'Libye',
    geofabrik: 'africa/libya',
  },
  {
    code: 'MG',
    iso3: 'MDG',
    name: 'Madagascar',
    nameFr: 'Madagascar',
    geofabrik: 'africa/madagascar',
  },
  {
    code: 'MW',
    iso3: 'MWI',
    name: 'Malawi',
    nameFr: 'Malawi',
    geofabrik: 'africa/malawi',
  },
  {
    code: 'ML',
    iso3: 'MLI',
    name: 'Mali',
    nameFr: 'Mali',
    geofabrik: 'africa/mali',
  },
  {
    code: 'MR',
    iso3: 'MRT',
    name: 'Mauritania',
    nameFr: 'Mauritanie',
    geofabrik: 'africa/mauritania',
  },
  {
    code: 'MU',
    iso3: 'MUS',
    name: 'Mauritius',
    nameFr: 'Maurice',
    geofabrik: 'africa/mauritius',
  },
  {
    code: 'MA',
    iso3: 'MAR',
    name: 'Morocco',
    nameFr: 'Maroc',
    geofabrik: 'africa/morocco',
  },
  {
    code: 'MZ',
    iso3: 'MOZ',
    name: 'Mozambique',
    nameFr: 'Mozambique',
    geofabrik: 'africa/mozambique',
  },
  {
    code: 'NA',
    iso3: 'NAM',
    name: 'Namibia',
    nameFr: 'Namibie',
    geofabrik: 'africa/namibia',
  },
  {
    code: 'NE',
    iso3: 'NER',
    name: 'Niger',
    nameFr: 'Niger',
    geofabrik: 'africa/niger',
  },
  {
    code: 'NG',
    iso3: 'NGA',
    name: 'Nigeria',
    nameFr: 'Nigeria',
    geofabrik: 'africa/nigeria',
  },
  {
    code: 'RW',
    iso3: 'RWA',
    name: 'Rwanda',
    nameFr: 'Rwanda',
    geofabrik: 'africa/rwanda',
  },
  {
    code: 'ST',
    iso3: 'STP',
    name: 'São Tomé and Príncipe',
    nameFr: 'Sao Tomé-et-Principe',
    geofabrik: 'africa/sao-tome-and-principe',
  },
  {
    code: 'SN',
    iso3: 'SEN',
    name: 'Senegal',
    nameFr: 'Sénégal',
    geofabrik: 'africa/senegal-and-gambia',
  },
  {
    code: 'SC',
    iso3: 'SYC',
    name: 'Seychelles',
    nameFr: 'Seychelles',
    geofabrik: 'africa/seychelles',
  },
  {
    code: 'SL',
    iso3: 'SLE',
    name: 'Sierra Leone',
    nameFr: 'Sierra Leone',
    geofabrik: 'africa/sierra-leone',
  },
  {
    code: 'SO',
    iso3: 'SOM',
    name: 'Somalia',
    nameFr: 'Somalie',
    geofabrik: 'africa/somalia',
  },
  {
    code: 'ZA',
    iso3: 'ZAF',
    name: 'South Africa',
    nameFr: 'Afrique du Sud',
    geofabrik: 'africa/south-africa',
  },
  {
    code: 'SS',
    iso3: 'SSD',
    name: 'South Sudan',
    nameFr: 'Soudan du Sud',
    geofabrik: 'africa/south-sudan',
  },
  {
    code: 'SD',
    iso3: 'SDN',
    name: 'Sudan',
    nameFr: 'Soudan',
    geofabrik: 'africa/sudan',
  },
  {
    code: 'TZ',
    iso3: 'TZA',
    name: 'Tanzania',
    nameFr: 'Tanzanie',
    geofabrik: 'africa/tanzania',
  },
  {
    code: 'TG',
    iso3: 'TGO',
    name: 'Togo',
    nameFr: 'Togo',
    geofabrik: 'africa/togo',
  },
  {
    code: 'TN',
    iso3: 'TUN',
    name: 'Tunisia',
    nameFr: 'Tunisie',
    geofabrik: 'africa/tunisia',
  },
  {
    code: 'UG',
    iso3: 'UGA',
    name: 'Uganda',
    nameFr: 'Ouganda',
    geofabrik: 'africa/uganda',
  },
  {
    code: 'ZM',
    iso3: 'ZMB',
    name: 'Zambia',
    nameFr: 'Zambie',
    geofabrik: 'africa/zambia',
  },
  {
    code: 'ZW',
    iso3: 'ZWE',
    name: 'Zimbabwe',
    nameFr: 'Zimbabwe',
    geofabrik: 'africa/zimbabwe',
  },
];

const BY_CODE = new Map(AFRICAN_COUNTRIES.map((c) => [c.code, c]));

/** The catalogue entry of an ISO alpha-2 code (any case), or null. */
export function africanCountry(code: string): AfricanCountry | null {
  return BY_CODE.get(code.trim().toUpperCase()) ?? null;
}
