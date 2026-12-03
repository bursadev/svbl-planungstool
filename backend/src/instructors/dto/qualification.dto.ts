import { PartialType } from '@nestjs/mapped-types';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ListPageQuery } from '../../common/list-query.js';
import { IsDateOnly } from '../../common/validators.js';

export class CreateQualificationDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  /** Null or absent: does not expire. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  validityYears?: number | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateQualificationDto extends PartialType(
  CreateQualificationDto,
) {}

/** Filters of GET /qualifications; all optional. */
export class ListQualificationsQuery extends ListPageQuery {
  /** Words matched against the name. */
  @IsOptional()
  @IsString()
  q?: string;
}

/** Body of PUT /instructors/:id/qualifications/:qualificationId. */
export class SetInstructorQualificationDto {
  /** Last day it is valid; null or absent: does not expire. */
  @IsOptional()
  @IsDateOnly()
  validUntil?: string | null;
}
