import {
  africanCountry,
  type AfricaSubRegion,
} from '../catalog/africa-countries';

export type RoutingShardMode = 'single' | 'regional';

export interface ShardGroup {
  name: string;
  regions: string[];
  leftHandDriving: boolean;
}

export function routingShardMode(
  raw: string | undefined = process.env.OAM_ROUTING_SHARDS,
): RoutingShardMode {
  return raw?.trim().toLowerCase() === 'regional' ? 'regional' : 'single';
}

export function shardForCountry(code: string): AfricaSubRegion | 'other' {
  return africanCountry(code)?.region ?? 'other';
}

export function isLeftHandCountry(code: string): boolean {
  return africanCountry(code)?.driveSide === 'left';
}

/**
 * Groups active countries into either one continental merge (`single`) or
 * sub-regional OSRM shards (`west`, `east`, `north`, `central`, `southern`)
 * so large continental installs do not rebuild unrelated regions.
 */
export function buildShardGroups(
  countries: Array<{ code: string; osmRegion: string | null }>,
  mode: RoutingShardMode = routingShardMode(),
): ShardGroup[] {
  if (mode === 'single') {
    const regions = [
      ...new Set(
        countries.map(
          (c) => c.osmRegion?.trim() || africanCountry(c.code)?.geofabrik || '',
        ),
      ),
    ].filter(Boolean);
    const lhd =
      countries.length > 0 && countries.every((c) => isLeftHandCountry(c.code));
    return [{ name: 'all', regions, leftHandDriving: lhd }];
  }

  const buckets = new Map<
    string,
    Array<{ code: string; osmRegion: string | null }>
  >();
  for (const country of countries) {
    const shard = shardForCountry(country.code);
    const list = buckets.get(shard) ?? [];
    list.push(country);
    buckets.set(shard, list);
  }

  return [...buckets.entries()].map(([shard, items]) => ({
    name: shard,
    regions: [
      ...new Set(
        items.map(
          (c) => c.osmRegion?.trim() || africanCountry(c.code)?.geofabrik || '',
        ),
      ),
    ].filter(Boolean),
    leftHandDriving: items.every((c) => isLeftHandCountry(c.code)),
  }));
}
