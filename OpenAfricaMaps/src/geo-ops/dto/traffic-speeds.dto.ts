import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class TrafficSpeedSegmentDto {
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  fromOsmNodeId: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  toOsmNodeId: number;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(150)
  speedKmh: number;
}

export class TrafficSpeedsDto {
  @IsArray()
  @ArrayMaxSize(100_000)
  @ValidateNested({ each: true })
  @Type(() => TrafficSpeedSegmentDto)
  segments: TrafficSpeedSegmentDto[];

  /** Applies the speeds to the datasets in service, without a full rebuild. */
  @IsOptional()
  @IsBoolean()
  refresh?: boolean;

  @IsOptional()
  @IsBoolean()
  rebuild?: boolean;
}
