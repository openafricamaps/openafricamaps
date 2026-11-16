import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

export class CreateCountryDto {
  @ApiProperty({ example: 'ML', description: 'ISO 3166-1 alpha-2' })
  @IsString()
  @Length(2, 2, { message: 'Le code pays doit faire exactement deux lettres.' })
  code: string;

  @ApiPropertyOptional({
    example: 'Mali',
    description: 'Defaults to the name in the African catalogue.',
  })
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 'MLI', description: 'ISO 3166-1 alpha-3' })
  @IsString()
  @IsOptional()
  iso3?: string;

  @ApiPropertyOptional({
    example: 'africa/mali',
    description:
      'Geofabrik path of the OSM extract. Defaults to the African catalogue (Côte d’Ivoire is "africa/ivory-coast").',
  })
  @IsString()
  @IsOptional()
  osmRegion?: string;

  @ApiPropertyOptional({ example: 'Africa/Bamako' })
  @IsString()
  @IsOptional()
  timezone?: string;

  @ApiPropertyOptional({
    example: 'weekly',
    description:
      'manual, daily, weekly, monthly or a 5-field cron expression. Omitted: OAM_UPDATE_SCHEDULE.',
  })
  @IsString()
  @IsOptional()
  updateSchedule?: string;
}

export class SetScheduleDto {
  @ApiProperty({
    example: 'daily',
    nullable: true,
    description:
      'manual, daily, weekly, monthly, a cron expression, or null for the default.',
  })
  @IsString()
  @IsOptional()
  schedule: string | null;
}

export class StartImportDto {
  @ApiPropertyOptional({
    example: ['places.pharmacies', 'localities.osm'],
    description:
      'Clés du catalogue OpenAfricaMaps. Omis, la sélection par défaut couvre tout ce sans quoi la plateforme ne fonctionne pas.',
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  datasets?: string[];
}

export class ToggleCountryDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  enabled: boolean;
}
