import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { ListPageQuery } from '../../common/list-query.js';
import { CourseKind, Language, Track } from '../../database/enums.js';

export class RequiredDeviceDto {
  @IsUUID()
  deviceTypeId: string;

  @IsInt()
  @Min(1)
  quantity: number;
}

export class ReplaceRequirementsDto {
  @IsArray()
  @IsUUID('all', { each: true })
  qualificationIds: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RequiredDeviceDto)
  devices: RequiredDeviceDto[];
}

export class CreateCourseTypeDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(CourseKind)
  kind: CourseKind;

  @IsInt()
  @Min(1)
  durationDays: number;

  @IsOptional()
  @IsBoolean()
  maySpanWeeks?: boolean;

  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(Language, { each: true })
  languages: Language[];

  @IsOptional()
  @IsInt()
  @Min(1)
  minParticipants?: number | null;

  @IsInt()
  @Min(1)
  maxParticipants: number;

  /** Qualifikationen and Geräte, replaced as a whole when present (create and edit share the dialog). */
  @IsOptional()
  @ValidateNested()
  @Type(() => ReplaceRequirementsDto)
  requirements?: ReplaceRequirementsDto;
}

export class UpdateCourseTypeDto extends PartialType(CreateCourseTypeDto) {}

/** Filters of GET /course-types (and its CSV export); all optional. */
export class ListCourseTypesQuery extends ListPageQuery {
  /** Words matched against code and name. */
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(CourseKind)
  kind?: CourseKind;

  /** Course types in the Bildungsplan of this Lehrgang; `none` for those not in it. */
  @IsOptional()
  @IsIn([...Object.values(Track), 'none'])
  track?: Track | 'none';

  /** Course types offered in this language. */
  @IsOptional()
  @IsEnum(Language)
  language?: Language;
}
