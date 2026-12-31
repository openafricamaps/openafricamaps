import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AdminTokenGuard } from '../common/guards/admin-token.guard';
import { MetricsService } from '../observability/metrics.service';
import { ApiKeysService } from './api-keys.service';
import { ConsoleOverviewService } from './console-overview.service';
import { CreateApiKeyDto, UpdateApiKeyDto } from './dto/api-key.dto';

@ApiTags('Admin · Console')
@ApiBearerAuth()
@Controller('admin/console')
@Throttle({ default: { ttl: 60_000, limit: 30 } })
@UseGuards(AdminTokenGuard)
export class ConsoleController {
  constructor(
    private readonly overview: ConsoleOverviewService,
    private readonly keys: ApiKeysService,
    private readonly metrics: MetricsService,
  ) {}

  @Get('overview')
  @ApiOperation({
    summary:
      'Aggregated KPIs, 30-day usage & system overview for external admin frontends',
  })
  getOverview() {
    return this.overview.getOverview();
  }

  @Get('categories')
  @ApiOperation({ summary: 'Categories a custom place can take' })
  async categories() {
    return { data: await this.overview.categories() };
  }

  @Get('metrics')
  @ApiOperation({
    summary: 'The figures of `/metrics`, for the holder of the admin token',
  })
  @Header('Cache-Control', 'no-store')
  readMetrics() {
    return { data: this.metrics.renderPrometheus() };
  }

  @Get('keys')
  @ApiOperation({
    summary: 'List API keys with scopes, RPM, quotas and 30d usage',
  })
  async listKeys() {
    const items = await this.keys.listKeys();
    return { data: items, meta: { count: items.length } };
  }

  @Post('keys')
  @ApiOperation({
    summary: 'Create a new scoped API key (secret returned only once)',
  })
  createKey(@Body() body: CreateApiKeyDto) {
    return this.keys.createKey(body);
  }

  @Patch('keys/:id')
  @ApiOperation({ summary: 'Update API key scopes, origins or quotas' })
  updateKey(@Param('id') id: string, @Body() body: UpdateApiKeyDto) {
    return this.keys.updateKey(id, body);
  }

  @Post('keys/:id/rotate')
  @ApiOperation({
    summary: 'Rotate an API key secret while preserving stats & configuration',
  })
  rotateKey(@Param('id') id: string) {
    return this.keys.rotateKey(id);
  }

  @Delete('keys/:id')
  @ApiOperation({ summary: 'Revoke an API key immediately' })
  revokeKey(@Param('id') id: string) {
    return this.keys.revokeKey(id);
  }

  @Get('usage')
  @ApiOperation({ summary: 'Daily API usage breakdown' })
  @ApiQuery({ name: 'days', required: false, example: '30' })
  @ApiQuery({ name: 'keyId', required: false })
  usage(@Query('days') daysRaw?: string, @Query('keyId') keyId?: string) {
    const days = daysRaw ? Number(daysRaw) : 30;
    return this.keys.usageReport({
      days: Number.isFinite(days) ? days : 30,
      keyId: keyId?.trim() || undefined,
    });
  }
}
