import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { DOMAIN_MODULES } from './app-modules/domain.modules';
import { INFRASTRUCTURE_MODULES } from './app-modules/infrastructure.modules';

@Module({
  // Order matters: it sets the route registration order.
  imports: [...INFRASTRUCTURE_MODULES, ...DOMAIN_MODULES],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
