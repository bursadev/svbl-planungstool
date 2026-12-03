import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ReviewStatus } from '../../database/enums.js';

/** `PUT /reviews/:type/:id`: the new Prüfstatus; a note is kept with any status, required for «markiert». */
export class SetReviewDto {
  @IsEnum(ReviewStatus)
  status: ReviewStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}
