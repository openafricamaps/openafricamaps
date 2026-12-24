import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_RADIUS_METERS } from '../places/place-query.types';

export class PolygonDto {
  @IsIn(['Polygon'])
  type: 'Polygon';

  /** Rings of [lng, lat] pairs, checked by `parseAggregateZone`. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  coordinates: unknown[];
}

export class AggregateCenterDto {
  @IsLatitude()
  latitude: number;

  @IsLongitude()
  longitude: number;
}

export class PlacesAggregateDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => PolygonDto)
  polygon?: PolygonDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => AggregateCenterDto)
  center?: AggregateCenterDto;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(MAX_RADIUS_METERS)
  radiusMeters?: number;

  /** Category slugs; every category when omitted. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  categories?: string[];
}
