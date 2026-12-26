import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsISO8601,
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

export const MAX_FLEET_VEHICLES = 20;
export const MAX_FLEET_STOPS = 80;

export class FleetPointDto {
  @IsLatitude()
  latitude: number;

  @IsLongitude()
  longitude: number;
}

export class FleetVehicleDto {
  @IsString()
  @Length(1, 80)
  id: string;

  @ValidateNested()
  @Type(() => FleetPointDto)
  start: FleetPointDto;

  /** Where the tour ends; back to `start` when omitted. */
  @IsOptional()
  @ValidateNested()
  @Type(() => FleetPointDto)
  end?: FleetPointDto;

  /** The tour ends at its last stop. */
  @IsOptional()
  @IsBoolean()
  openEnd?: boolean;

  /** In the unit of the `demand` of the stops: parcels, kilos… */
  @IsOptional()
  @IsNumber()
  @Min(0)
  capacity?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxStops?: number;

  /** Leaves at this moment; `departureTime` of the request when omitted. */
  @IsOptional()
  @IsISO8601()
  availableFrom?: string;

  @IsOptional()
  @IsISO8601()
  availableUntil?: string;
}

export class FleetStopDto extends FleetPointDto {
  @IsString()
  @Length(1, 80)
  id: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  demand?: number;

  /** Time spent on the spot. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(86_400)
  serviceSeconds?: number;

  /** Not served before; the vehicle waits. */
  @IsOptional()
  @IsISO8601()
  notBefore?: string;

  @IsOptional()
  @IsISO8601()
  notAfter?: string;
}

export class OptimizeFleetDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_FLEET_VEHICLES)
  @ValidateNested({ each: true })
  @Type(() => FleetVehicleDto)
  vehicles: FleetVehicleDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_FLEET_STOPS)
  @ValidateNested({ each: true })
  @Type(() => FleetStopDto)
  stops: FleetStopDto[];

  @IsOptional()
  @IsString()
  mode?: string;

  @IsOptional()
  @IsISO8601()
  departureTime?: string;

  /** Tours of similar length rather than the shortest total. */
  @IsOptional()
  @IsBoolean()
  balance?: boolean;

  /** `false` leaves out the line of each tour, for a faster answer. */
  @IsOptional()
  @IsBoolean()
  geometry?: boolean;
}
