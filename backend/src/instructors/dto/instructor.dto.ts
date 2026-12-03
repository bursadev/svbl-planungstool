import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { ListPageQuery } from '../../common/list-query.js';
import {
  EmploymentType,
  InstructorStatus,
  Language,
} from '../../database/enums.js';

export class CreateInstructorDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  @IsOptional()
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsString()
  phone?: string | null;

  @IsEnum(EmploymentType)
  employmentType: EmploymentType;

  /**
   * Einsatzstandorte in order of preference, at least one: the first is the
   * Heimstandort.
   */
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  locationIds: string[];

  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(Language, { each: true })
  languages: Language[];

  @IsOptional()
  @IsEnum(InstructorStatus)
  status?: InstructorStatus;
}

export class UpdateInstructorDto extends PartialType(CreateInstructorDto) {}

export class ReplaceSkillsDto {
  @IsArray()
  @IsUUID('all', { each: true })
  skillIds: string[];
}

/** Certificate state for today, as the detail page derives it from `validUntil` and the type's `warningLeadDays`. */
export const CERTIFICATE_STATUSES = ['valid', 'expiring', 'expired'] as const;
export type CertificateStatusFilter = (typeof CERTIFICATE_STATUSES)[number];

/** Filters of GET /instructors; all optional. */
export class ListInstructorsQuery extends ListPageQuery {
  /** Words matched against name, e-mail, phone and Heimstandort name. */
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsUUID()
  skillId?: string;

  @IsOptional()
  @IsEnum(Language)
  language?: Language;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  /** Kept for compatibility; the screen uses `archive` (inactive = archived). */
  @IsOptional()
  @IsEnum(InstructorStatus)
  status?: InstructorStatus;

  /** Has a certificate of this type (combined with `certificateStatus`: the same certificate). */
  @IsOptional()
  @IsUUID()
  certificateTypeId?: string;

  /** Has a certificate in this state today. */
  @IsOptional()
  @IsIn(CERTIFICATE_STATUSES)
  certificateStatus?: CertificateStatusFilter;
}
