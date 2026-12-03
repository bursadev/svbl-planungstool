import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Put,
} from '@nestjs/common';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles, WRITE_ROLES } from '../auth/roles.decorator.js';
import { uuidPipe } from '../common/uuid.pipe.js';
import { SetReviewDto } from './dto/review.dto.js';
import { REVIEWABLE_TYPES, type ReviewableType } from './reviewables.js';
import { ReviewsService } from './reviews.service.js';

const typePipe = new ParseEnumPipe(
  Object.fromEntries(REVIEWABLE_TYPES.map((t) => [t, t])),
);

/** `/reviews/:type/:id`: the Prüfung of a Stammdaten row (type as in the audit log, e.g. `course_type`). */
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get(':type/:id')
  get(
    @Param('type', typePipe) type: ReviewableType,
    @Param('id', uuidPipe) id: string,
  ) {
    return this.reviews.get(type, id);
  }

  @Put(':type/:id')
  @Roles(...WRITE_ROLES)
  set(
    @Param('type', typePipe) type: ReviewableType,
    @Param('id', uuidPipe) id: string,
    @Body() dto: SetReviewDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reviews.set(type, id, dto, user);
  }
}
