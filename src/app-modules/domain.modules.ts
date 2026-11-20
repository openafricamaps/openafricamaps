import { ConsoleModule } from '../console/console.module';
import { GeoOpsModule } from '../geo-ops/geo-ops.module';
import { HealthModule } from '../health/health.module';
import { PublicApiModule } from '../public-api/public-api.module';

/** Public API, internal import & console surfaces (`/v1/admin/*`) and health checks. */
export const DOMAIN_MODULES = [
  PublicApiModule,
  GeoOpsModule,
  ConsoleModule,
  HealthModule,
];
