import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isFeatureOn } from '../../settings/features';
import { FEATURE_KEY } from '../decorators/feature.decorator';
import { PublicApiError, PublicErrorCode } from '../public-api.errors';

/** Refuses the routes of a feature switched off in the administration. */
@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const feature = this.reflector.getAllAndOverride<string>(FEATURE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!feature || isFeatureOn(feature)) return true;
    throw PublicApiError.forbidden(
      PublicErrorCode.FEATURE_DISABLED,
      `The operator of this service has switched off "${feature}".`,
    );
  }
}
