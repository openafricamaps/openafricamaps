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

  @ApiProperty({ example: 'Mali' })
  @IsString()
  @IsNotEmpty({ message: 'Le nom du pays est obligatoire.' })
  name: string;

  @ApiPropertyOptional({ example: 'MLI', description: 'ISO 3166-1 alpha-3' })
  @IsString()
  @IsOptional()
  iso3?: string;

  @ApiPropertyOptional({
    example: 'mali',
    description:
      'Région du fournisseur de données. Ne se déduit PAS du code ISO : la Côte d’Ivoire est « ivory-coast » chez Geofabrik.',
  })
  @IsString()
  @IsOptional()
  osmRegion?: string;

  @ApiPropertyOptional({ example: 'Africa/Bamako' })
  @IsString()
  @IsOptional()
  timezone?: string;
}

export class StartImportDto {
  @ApiPropertyOptional({
    example: ['places.pharmacies', 'geo.water'],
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
