import {
  IsBase64,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ListPageQuery } from '../../common/list-query.js';
import { Track } from '../../database/enums.js';

/**
 * Filters of GET /apprentices; all optional. The archive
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

  /** The track of the cohort. */
  @IsOptional()
  @IsEnum(Track)
  track?: Track;
}

/** Swiss AHV number as printed on the insurance card: `756.1234.5678.97`. */
export const AHV_NUMBER = /^756\.\d{4}\.\d{4}\.\d{2}$/;

/**
 * A Lernende/r entered by hand (most come from the school export). Name,
 * Lehrgang, Lehrbeginn and school are required; the class must belong to the school.
 */
export class CreateApprenticeDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  /** Lehrgang and Lehrbeginn (start year of the school year) name the Jahrgang; it is created if new. */
  @IsEnum(Track)
  track: Track;

  @IsInt()
  @Min(2000)
  @Max(2100)
  startYear: number;

  @IsUUID()
  vocationalSchoolId: string;

  @IsOptional()
  @IsUUID()
  schoolClassId?: string | null;

  @IsOptional()
  @Matches(AHV_NUMBER)
  ahvNumber?: string | null;

  @IsOptional()
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsDateString({ strict: true })
  birthDate?: string | null;
}

/**
 * What a planner may correct on a Lernende/r. `null` clears the AHV number,
 * the e-mail, the birth date or the class; a new school without a class clears the class.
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

  @IsOptional()
  @IsDateString({ strict: true })
  birthDate?: string | null;
}

/**
 * `POST /school-classes/:id/apprentices/import`: the school's file for one
 * class (.xlsx or .csv, base64) and the Lehrgang and Lehrbeginn of all its rows.
 */
export class ImportApprenticesDto {
  @IsBase64()
  @MaxLength(10_000_000)
  file: string;

  @IsString()
  @MaxLength(200)
  fileName: string;

  /** Lehrgang and Lehrbeginn of every row; the Jahrgang is created if new. */
  @IsEnum(Track)
  track: Track;

  @IsInt()
  @Min(2000)
  @Max(2100)
  startYear: number;
}
