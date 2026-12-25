import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional } from 'class-validator';

/** The values themselves are checked by `SettingsService`. */
export class ChangeSettingsDto {
  @ApiPropertyOptional({
    description: 'Names of `.env`; `null` goes back to the value of `.env`.',
    example: { OAM_UPDATE_SCHEDULE: 'daily', OAM_ETA_FACTOR: null },
  })
  @IsOptional()
  @IsObject()
  settings?: Record<string, string | null>;

  @ApiPropertyOptional({
    description: 'Features to switch on (`true`) or off (`false`).',
    example: { offlineMaps: false },
  })
  @IsOptional()
  @IsObject()
  features?: Record<string, boolean>;
}
