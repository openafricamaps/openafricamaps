/**
 * Source des extraits par pays.
 *
 * Geofabrik publie un fichier par pays, reconstruit quotidiennement. Le chemin
 * ne se déduit PAS du code ISO — la Côte d'Ivoire s'y appelle « ivory-coast »,
 * et le continent fait partie de l'URL — d'où la table explicite.
 */
const GEOFABRIK_PATHS: Record<string, string> = {
  ML: 'africa/mali',
  // Geofabrik publie le Sénégal avec la Gambie, dans un seul fichier.
  SN: 'africa/senegal-and-gambia',
  CI: 'africa/ivory-coast',
  BF: 'africa/burkina-faso',
  GN: 'africa/guinea',
  NE: 'africa/niger',
  TG: 'africa/togo',
  BJ: 'africa/benin',
  GH: 'africa/ghana',
  NG: 'africa/nigeria',
  KE: 'africa/kenya',
  ZA: 'africa/south-africa',
};

/**
 * Miroir de secours (openstreetmap.fr), utilisé quand Geofabrik ne répond
 * pas — il lui arrive de renvoyer ses fichiers en boucle de redirection.
 * Mêmes données OSM, découpées un peu différemment aux frontières.
 */
const OSMFR_PATHS: Record<string, string> = {
  ML: 'africa/mali',
  SN: 'africa/senegal',
  CI: 'africa/ivory_coast',
  BF: 'africa/burkina_faso',
  GN: 'africa/guinea',
  NE: 'africa/niger',
  TG: 'africa/togo',
  BJ: 'africa/benin',
  GH: 'africa/ghana',
  NG: 'africa/nigeria',
  KE: 'africa/kenya',
  ZA: 'africa/south_africa',
};

/** Sources de l'extrait d'un pays, dans l'ordre où les essayer. */
export function extractUrls(countryCode: string): string[] {
  const code = countryCode.toUpperCase();
  const path = GEOFABRIK_PATHS[code];
  if (!path) {
    throw new Error(
      `Aucun extrait connu pour « ${countryCode} ». Ajoutez son chemin dans GEOFABRIK_PATHS.`,
    );
  }
  const urls = [`https://download.geofabrik.de/${path}-latest.osm.pbf`];
  if (OSMFR_PATHS[code]) {
    urls.push(
      `https://download.openstreetmap.fr/extracts/${OSMFR_PATHS[code]}-latest.osm.pbf`,
    );
  }
  return urls;
}

export function extractUrl(countryCode: string): string {
  return extractUrls(countryCode)[0];
}
