import { applyDecorators, Controller, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminTokenGuard } from '../common/guards/admin-token.guard';

/** Internal surface `/v1/admin/geo`, protected by `OAM_ADMIN_TOKEN`. */
export function GeoAdminController() {
  return applyDecorators(
    ApiTags('Admin'),
    ApiBearerAuth(),
    Controller('admin/geo'),
    UseGuards(AdminTokenGuard),
  );
}
