import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';

import { IsGreaterThanField } from '../validators/is-greater-than-field.validator';

/** Emprise `?minLat&minLng&maxLat&maxLng` (degrés), coins sud-ouest et nord-est. */
export class BboxQueryDto {
  @ApiProperty({ example: 12.55 })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  minLat: number;

  @ApiProperty({ example: -8.1 })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  minLng: number;

  @ApiProperty({ example: 12.7 })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  @IsGreaterThanField('minLat', {
    message: 'maxLat doit être supérieure ou égale à minLat.',
  })
  maxLat: number;

  @ApiProperty({ example: -7.9 })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  @IsGreaterThanField('minLng', {
    message: 'maxLng doit être supérieure ou égale à minLng.',
  })
  maxLng: number;
}
