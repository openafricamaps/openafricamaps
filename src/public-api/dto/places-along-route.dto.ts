import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_SEARCH_QUERY_LENGTH } from '../../common/utils/sql-like.util';

export class RouteLineStringDto {
  @IsIn(['LineString'])
  type: 'LineString';

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(1000)
  coordinates: unknown[];
}

export class PlacesAlongRouteDto {
  @ValidateNested()
  @Type(() => RouteLineStringDto)
  route: RouteLineStringDto;

  @IsOptional()
  @IsNumber()
  @Min(25)
  @Max(5000)
  bufferMeters?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_SEARCH_QUERY_LENGTH)
  q?: string;

  @IsOptional()
  @IsBoolean()
  openNow?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}
