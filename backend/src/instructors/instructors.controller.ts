import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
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
  CreateAvailabilityDto,
  UpdateAvailabilityDto,
} from './dto/availability.dto.js';
import {
  CreateInstructorDto,
  ListInstructorsQuery,
  UpdateInstructorDto,
} from './dto/instructor.dto.js';
import { SetInstructorQualificationDto } from './dto/qualification.dto.js';
import { InstructorsService } from './instructors.service.js';

@Controller('instructors')
export class InstructorsController {
  constructor(private readonly instructors: InstructorsService) {}

  @Get()
  async list(
    @Query() query: ListInstructorsQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendPage(res, await this.instructors.list(query));
  }

  @Get(':id')
  get(@Param('id', uuidPipe) id: string) {
    return this.instructors.get(id);
  }

  @Post()
  @Roles(...WRITE_ROLES)
  create(@Body() dto: CreateInstructorDto, @CurrentUser() user: AuthUser) {
    return this.instructors.create(dto, user);
  }

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  update(
    @Param('id', uuidPipe) id: string,
    @Body() dto: UpdateInstructorDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.instructors.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  @HttpCode(204)
  remove(@Param('id', uuidPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.instructors.remove(id, user);
  }

  /** Tab «Verlauf» of an Ausbilder; for the roles that may write. */
  @Get(':id/history')
  @Roles(...WRITE_ROLES)
  history(@Param('id', uuidPipe) id: string) {
    return this.instructors.history(id);
  }

  /** Gives the Ausbilder the qualification or changes its «gültig bis». */
  @Put(':id/qualifications/:qualificationId')
  @Roles(...WRITE_ROLES)
  setQualification(
    @Param('id', uuidPipe) id: string,
    @Param('qualificationId', uuidPipe) qualificationId: string,
    @Body() dto: SetInstructorQualificationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.instructors.setQualification(
      id,
      qualificationId,
      dto.validUntil,
      user,
    );
  }

  @Delete(':id/qualifications/:qualificationId')
  @Roles(...WRITE_ROLES)
  @HttpCode(204)
  removeQualification(
    @Param('id', uuidPipe) id: string,
    @Param('qualificationId', uuidPipe) qualificationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.instructors.removeQualification(id, qualificationId, user);
  }

  @Get(':id/availabilities')
  async listAvailabilities(@Param('id', uuidPipe) id: string) {
    return (await this.instructors.get(id)).availabilities;
  }

  @Post(':id/availabilities')
  @Roles(...WRITE_ROLES)
  addAvailability(
    @Param('id', uuidPipe) id: string,
    @Body() dto: CreateAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.instructors.addAvailability(id, dto, user);
  }
}

@Controller('availabilities')
export class AvailabilitiesController {
  constructor(private readonly instructors: InstructorsService) {}

  @Patch(':id')
  @Roles(...WRITE_ROLES)
  update(
    @Param('id', uuidPipe) id: string,
    @Body() dto: UpdateAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.instructors.updateAvailability(id, dto, user);
  }

  @Delete(':id')
  @Roles(...WRITE_ROLES)
  @HttpCode(204)
  remove(@Param('id', uuidPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.instructors.removeAvailability(id, user);
  }

  @Post(':id/approve')
  @Roles(...WRITE_ROLES)
  @HttpCode(200)
  approve(@Param('id', uuidPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.instructors.decideAvailability(id, 'approve', user);
  }

  @Post(':id/reject')
  @Roles(...WRITE_ROLES)
  @HttpCode(200)
  reject(@Param('id', uuidPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.instructors.decideAvailability(id, 'reject', user);
  }
}
