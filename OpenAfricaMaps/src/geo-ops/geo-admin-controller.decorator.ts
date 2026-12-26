import { applyDecorators, Controller, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AdminTokenGuard } from '../common/guards/admin-token.guard';

/** Internal surface `/v1/admin/geo`, protected by `OAM_ADMIN_TOKEN`. */
export function GeoAdminController() {
  return applyDecorators(
    ApiTags('Admin'),
    ApiBearerAuth(),
    Controller('admin/geo'),
    Throttle({ default: { ttl: 60_000, limit: 30 } }),
    UseGuards(AdminTokenGuard),
  );
}
