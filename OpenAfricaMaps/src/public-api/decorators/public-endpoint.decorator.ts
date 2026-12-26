import {
  applyDecorators,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiSecurity } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiKeyGuard } from '../guards/api-key.guard';
import { EnvelopeInterceptor } from '../interceptors/envelope.interceptor';
import { PublicExceptionFilter } from '../filters/public-exception.filter';
import { FeatureGuard } from '../guards/feature.guard';

/**
 * Applies the full public-endpoint chain: features switched off
 * (`FeatureGuard`), access control and rate limiting
 * (`ApiKeyGuard`), response envelope and error format.
 */
export function PublicApiEndpoint() {
  return applyDecorators(
    // The global IP throttler is replaced by ApiKeyGuard's own limiter,
    // which counts per key when keys are configured.
    SkipThrottle(),
    UseGuards(FeatureGuard, ApiKeyGuard),
    UseInterceptors(EnvelopeInterceptor),
    UseFilters(PublicExceptionFilter),
    ApiSecurity('ApiKey'),
  );
}
