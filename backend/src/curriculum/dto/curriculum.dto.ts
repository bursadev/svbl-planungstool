import { PartialType } from '@nestjs/mapped-types';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Track } from '../../database/enums.js';

export class CreateCurriculumModuleDto {
  @IsEnum(Track)
  track: Track;

  @IsUUID()
  courseTypeId: string;

  @IsInt()
  @Min(1)
  @Max(6)
  semester: number;

  @IsInt()
  @Min(1)
  sequence: number;

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  prerequisiteModuleIds?: string[];
}

export class UpdateCurriculumModuleDto extends PartialType(
  CreateCurriculumModuleDto,
) {}

export class ListModulesQuery {
  @IsOptional()
  @IsEnum(Track)
  track?: Track;
}
