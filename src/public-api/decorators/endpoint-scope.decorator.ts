import { SetMetadata } from '@nestjs/common';

export type ApiKeyScope =
  | 'tiles'
  | 'styles'
  | 'geocode'
  | 'places'
  | 'routing'
  | 'transit'
  | 'offline'
  | 'elevation'
  | 'imagery'
  | 'tracking';

export const ENDPOINT_SCOPE_KEY = 'oam:endpoint_scope';

/** Declares the required API key scope for an endpoint or controller. */
export const EndpointScope = (scope: ApiKeyScope) =>
  SetMetadata(ENDPOINT_SCOPE_KEY, scope);
