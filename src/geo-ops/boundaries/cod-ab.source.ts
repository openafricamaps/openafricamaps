import { fetchWithTimeout } from './fetch-with-timeout';

/** URL de l'archive GeoJSON COD-AB d'un pays sur HDX (OCHA), ou `null`. */
export async function findCodAbArchiveUrl(
  iso3: string,
): Promise<string | null> {
  try {
    const r = await fetchWithTimeout(
      `https://data.humdata.org/api/3/action/package_show?id=cod-ab-${iso3.toLowerCase()}`,
      30000,
    );
    if (!r.ok) return null;

    const d: any = await r.json();
    const res = (d?.result?.resources ?? []).find(
      (x: any) =>
        String(x.format).toUpperCase() === 'GEOJSON' &&
        String(x.url).endsWith('.zip'),
    );
    return res?.url ?? null;
  } catch {
    return null;
  }
}
