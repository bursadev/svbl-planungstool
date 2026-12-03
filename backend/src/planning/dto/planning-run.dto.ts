import {
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDateOnly } from '../../common/validators.js';

/**
 * POST /planning-runs: the school year to plan (`schoolYear: 2027` is 2027/28, 1 August to
 * 31 July), or a free period for trials; the label defaults to «Schuljahr 2027/28».
 */
export class CreatePlanningRunDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;

  /** Calendar year the school year starts in. */
  @IsOptional()
  @IsInt()
  @Min(2020)
  @Max(2100)
  schoolYear?: number;

  @IsOptional()
  @IsDateOnly()
  periodStartsOn?: string;

  @IsOptional()
  @IsDateOnly()
  periodEndsOn?: string;
}

/** PUT /planning/scoring: the weights of the search; unknown keys are ignored, missing ones keep their default. */
export class UpdateScoringDto {
  @IsObject()
  config: Record<string, unknown>;
}

/** POST /planning-runs/:id/courses/:courseId/fix: the index of the option from GET …/fix-options. */
export class ApplyFixDto {
  @IsInt()
  @Min(0)
  option: number;
}
