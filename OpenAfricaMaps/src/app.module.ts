import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { DOMAIN_MODULES } from './app-modules/domain.modules';
import { INFRASTRUCTURE_MODULES } from './app-modules/infrastructure.modules';
import { VisitorThrottlerGuard } from './common/guards/visitor-throttler.guard';
import { MetricsInterceptor } from './observability/metrics.interceptor';

@Module({
  // Order matters: it sets the route registration order.
  imports: [...INFRASTRUCTURE_MODULES, ...DOMAIN_MODULES],
  providers: [
    { provide: APP_GUARD, useClass: VisitorThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
  ],
})
export class AppModule {}
