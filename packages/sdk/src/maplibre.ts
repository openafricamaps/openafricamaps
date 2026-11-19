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

  return {
    style: client.styleUrl(styleId, { lang: opts?.lang }),
    transformRequest(url: string) {
      if (client.apiKey && url.startsWith(origin)) {
        return {
          url,
          headers: { Authorization: `Bearer ${client.apiKey}` },
        };
      }
      return { url };
    },
  };
}
