import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Location } from '../locations/location.entity.js';
import { SystemModule } from '../system/system.module.js';
import { Availability } from './availability.entity.js';
import { InstructorLocation } from './instructor-location.entity.js';
import { InstructorQualification } from './instructor-qualification.entity.js';
import { Instructor } from './instructor.entity.js';
import {
  AvailabilitiesController,
  InstructorsController,
} from './instructors.controller.js';
import { InstructorsService } from './instructors.service.js';
import { Qualification } from './qualification.entity.js';
import { QualificationsController } from './qualifications.controller.js';
import { QualificationsService } from './qualifications.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Qualification,
      Instructor,
      InstructorLocation,
      InstructorQualification,
      Availability,
      // Read-only here: validation of references.
      Location,
    ]),
    SystemModule,
  ],
  controllers: [
    QualificationsController,
    InstructorsController,
    AvailabilitiesController,
  ],
  providers: [QualificationsService, InstructorsService],
  exports: [TypeOrmModule, QualificationsService, InstructorsService],
})
export class InstructorsModule {}
