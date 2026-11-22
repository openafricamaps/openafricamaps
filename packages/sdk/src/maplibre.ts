import type { OamClient } from './client';

export interface MapLibreInitOptions {
  style: string;
  transformRequest: (
    url: string,
    resourceType?: string,
  ) => { url: string; headers?: Record<string, string> };
}

/**
 * Generates ready-to-pass `new maplibregl.Map(...)` options that inject the
 * client API key cleanly on tile and style requests targeting this OAM server.
 */
export function createMapLibreOptions(
  client: OamClient,
  opts?: { style?: 'light' | 'dark' | 'white' | 'grayscale' | 'black'; lang?: string },
): MapLibreInitOptions {
  const styleId = opts?.style ?? 'light';
  const origin = new URL(client.baseUrl).origin;
  const styleUrl = new URL(
    `${client.baseUrl}/maps/styles/${encodeURIComponent(styleId)}`,
  );
  if (opts?.lang) styleUrl.searchParams.set('lang', opts.lang);

  return {
    style: styleUrl.toString(),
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
