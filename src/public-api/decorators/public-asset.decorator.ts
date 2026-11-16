import { SetMetadata } from '@nestjs/common';

export const PUBLIC_ASSET_KEY = 'public_api_public_asset';

/**
 * Marque un asset cartographique public (tuiles vectorielles, polices, sprites)
 * servi en proxy par le backend OpenAfricaMaps.
 *
 * Ces assets sont appelés intensivement et de manière asynchrone par MapLibre
 * sans garantie qu'un en-tête d'autorisation ou un paramètre de clé soit
 * injecté par le moteur de rendu natif sur chaque sous-requête.
 */
export const PublicAsset = () => SetMetadata(PUBLIC_ASSET_KEY, true);
