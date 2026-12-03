import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles, WRITE_ROLES } from '../auth/roles.decorator.js';
import { sendPage } from '../common/list-query.js';
import { uuidPipe } from '../common/uuid.pipe.js';
import {
  CreateQualificationDto,
  ListQualificationsQuery,
  UpdateQualificationDto,
} from './dto/qualification.dto.js';
import { QualificationsService } from './qualifications.service.js';

/** The Qualifikationen catalog (Kataloge). */
@Controller('qualifications')
export class QualificationsController {
  constructor(private readonly qualifications: QualificationsService) {}

  @Get()
  async list(
    @Query() query: ListQualificationsQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendPage(res, await this.qualifications.list(query));
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Body() dto: CreateQualificationDto, @CurrentUser() user: AuthUser) {
    return this.qualifications.create(dto, user);
  }

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  update(
    @Param('id', uuidPipe) id: string,
    @Body() dto: UpdateQualificationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.qualifications.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  @HttpCode(204)
  remove(@Param('id', uuidPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.qualifications.remove(id, user);
  }
}
