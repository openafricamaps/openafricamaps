import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_RADIUS_METERS } from '../places/place-query.types';
import { AggregateCenterDto, PolygonDto } from './places-aggregate.dto';

export const MAX_GEOFENCE_POINTS = 100;
export const MAX_GEOFENCE_ZONES = 50;

export class GeofencePointDto {
  @IsOptional()
  @IsString()
  @Length(1, 80)
  id?: string;

  @IsLatitude()
  latitude: number;

  @IsLongitude()
  longitude: number;
}

/** One of `area`, `polygon` or `center`. */
export class GeofenceZoneDto {
  @IsString()
  @Length(1, 80)
  id: string;

  /** Id or slug of an administrative area. */
  @IsOptional()
  @IsString()
  @Length(1, 120)
  area?: string;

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
}

export class GeofenceDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_GEOFENCE_POINTS)
  @ValidateNested({ each: true })
  @Type(() => GeofencePointDto)
  points: GeofencePointDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_GEOFENCE_ZONES)
  @ValidateNested({ each: true })
  @Type(() => GeofenceZoneDto)
  zones: GeofenceZoneDto[];
}
