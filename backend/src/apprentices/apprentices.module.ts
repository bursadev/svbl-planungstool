import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cohort } from '../curriculum/cohort.entity.js';
import { Location } from '../locations/location.entity.js';
import { SystemModule } from '../system/system.module.js';
import { Apprentice } from './apprentice.entity.js';
import {
  ApprenticesController,
  SchoolClassesController,
  SchoolHolidaysController,
  VocationalSchoolsController,
} from './apprentices.controller.js';
import { ApprenticesService } from './apprentices.service.js';
import { Attendance } from './attendance.entity.js';
import { Enrollment } from './enrollment.entity.js';
import { SchoolClassDay } from './school-class-day.entity.js';
import { SchoolClass } from './school-class.entity.js';
import { SchoolHoliday } from './school-holiday.entity.js';
import { SchoolsService } from './schools.service.js';
import { VocationalSchool } from './vocational-school.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VocationalSchool,
      SchoolHoliday,
      SchoolClass,
      SchoolClassDay,
      Apprentice,
      Enrollment,
      Attendance,
      // Read-only here: reference validation.
      Location,
      Cohort,
    ]),
    SystemModule,
  ],
  controllers: [
    VocationalSchoolsController,
    SchoolClassesController,
    SchoolHolidaysController,
    ApprenticesController,
  ],
  providers: [SchoolsService, ApprenticesService],
  exports: [TypeOrmModule, SchoolsService, ApprenticesService],
})
export class ApprenticesModule {}
