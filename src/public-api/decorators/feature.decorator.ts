import { SetMetadata } from '@nestjs/common';
import type { PUBLIC_API_FEATURES } from '../controllers/root-capabilities';

export const FEATURE_KEY = 'oam:feature';

/** The feature a route belongs to: it answers 403 while that feature is off. */
export const Feature = (feature: keyof typeof PUBLIC_API_FEATURES) =>
  SetMetadata(FEATURE_KEY, feature);
