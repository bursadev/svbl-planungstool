import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ListPageQuery } from '../../common/list-query.js';
import { Language } from '../../database/enums.js';

export class CreateVocationalSchoolDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  /** Language of instruction; becomes the course language of its apprentices. */
  @IsEnum(Language)
  language: Language;

  @IsUUID()
  nearestLocationId: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateVocationalSchoolDto extends PartialType(
  CreateVocationalSchoolDto,
) {}

/** Filters of GET /vocational-schools (and its CSV export); all optional. */
export class ListVocationalSchoolsQuery extends ListPageQuery {
  /** Words matched against the name and the ÜK-Standort. */
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(Language)
  language?: Language;

  @IsOptional()
  @IsUUID()
  nearestLocationId?: string;
}

export class CreateSchoolClassDto {
  @IsString()
  @IsNotEmpty()
  code: string;
}

export class UpdateSchoolClassDto extends PartialType(CreateSchoolClassDto) {}

export class SchoolClassDayDto {
  @IsInt()
  @Min(1)
  @Max(7)
  weekday: number;
}

/** Replaces the school days of a class for one school year. */
export class ReplaceSchoolClassDaysDto {
  @IsInt()
  @Min(2000)
  @Max(2100)
  schoolYearStart: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SchoolClassDayDto)
  days: SchoolClassDayDto[];
}
