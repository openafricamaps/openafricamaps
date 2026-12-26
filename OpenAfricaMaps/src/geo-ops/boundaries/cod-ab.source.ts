import { assertSafeExternalUrl } from '../../common/utils/safe-url.util';
import { fetchWithTimeout } from './fetch-with-timeout';

/** URL de l'archive GeoJSON COD-AB d'un pays sur HDX (OCHA), ou `null`. */
export async function findCodAbArchiveUrl(
  iso3: string,
): Promise<string | null> {
  if (!/^[a-z]{3}$/i.test(iso3)) return null;
  try {
    const r = await fetchWithTimeout(
      `https://data.humdata.org/api/3/action/package_show?id=cod-ab-${iso3.toLowerCase()}`,
      30000,
    );
    if (!r.ok) return null;

    const d = (await r.json()) as {
      result?: { resources?: Array<{ format?: unknown; url?: unknown }> };
    };
    const res = (d?.result?.resources ?? []).find(
      (x) =>
        String(x.format).toUpperCase() === 'GEOJSON' &&
        String(x.url).endsWith('.zip'),
    );
    if (typeof res?.url !== 'string') return null;
    return assertSafeExternalUrl(res.url);
  } catch {
    return null;
  }
}
