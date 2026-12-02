import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { ListPageQuery } from '../../common/list-query.js';
import { Track } from '../../database/enums.js';

/**
 * Filters of GET /apprentices (and its CSV export); all optional. The archive
 * scope maps onto the status: active = `active`, archived = finished or dropped.
 */
export class ListApprenticesQuery extends ListPageQuery {
  /** Words matched against name, e-mail and class. */
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsUUID()
  vocationalSchoolId?: string;

  @IsOptional()
  @IsUUID()
  cohortId?: string;

  /** A class of the school; only meaningful together with its school. */
  @IsOptional()
  @IsUUID()
  schoolClassId?: string;

  /** The year the cohort started (Lehrjahr), across both tracks. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  startYear?: number;

  /** The track of the cohort. */
  @IsOptional()
  @IsEnum(Track)
  track?: Track;
}

/** Swiss AHV number as printed on the insurance card: `756.1234.5678.97`. */
export const AHV_NUMBER = /^756\.\d{4}\.\d{4}\.\d{2}$/;

/**
 * What a planner may correct on a Lernende/r. `null` clears the AHV number,
 * the e-mail or the class; a new school without a class clears the class.
 */
export class UpdateApprenticeDto {
  @IsOptional()
  @Matches(AHV_NUMBER)
  ahvNumber?: string | null;

  @IsOptional()
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsUUID()
  vocationalSchoolId?: string;

  @IsOptional()
  @IsUUID()
  schoolClassId?: string | null;
}
