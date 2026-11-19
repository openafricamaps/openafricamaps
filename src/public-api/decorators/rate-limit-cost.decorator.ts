import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_COST_KEY = 'oam:rate_limit_cost';

/**
 * Sets the rate-limit weight of a public endpoint (default 1; expensive
 * batch / matrix / optimization endpoints charge proportionally more units).
 */
export const RateLimitCost = (cost: number) =>
  SetMetadata(RATE_LIMIT_COST_KEY, Math.max(1, Math.floor(cost)));
