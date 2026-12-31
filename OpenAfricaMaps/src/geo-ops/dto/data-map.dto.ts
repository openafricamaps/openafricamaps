import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { LocalityKind } from '@prisma/client';

/** `outside` is what surrounds the countries, to hide it. */
export const DATA_LAYERS = [
  'places',
  'localities',
  'areas',
  'outside',
] as const;
export type DataLayer = (typeof DATA_LAYERS)[number];

export const MISSING_FIELDS = [
  'category',
  'address',
  'phone',
  'openingHours',
] as const;
export type MissingField = (typeof MISSING_FIELDS)[number];

/** What the map of the administration shows; everything when omitted. */
export class DataMapFilterDto {
  @IsOptional()
  @IsString()
  @MaxLength(2)
  country?: string;

  /** Part of a name, without regard for accents or capitals. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  /** Places only. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  /** Places only. */
  @IsOptional()
  @IsIn(['OSM', 'OVERTURE', 'CUSTOM'])
  source?: string;

  /** Places only: those without this information. */
  @IsOptional()
  @IsIn(MISSING_FIELDS)
  missing?: MissingField;

  /** Localities only. */
  @IsOptional()
  @IsIn(Object.values(LocalityKind))
  kind?: LocalityKind;

  /** Areas only. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  level?: number;
}
