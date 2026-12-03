import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CourseType } from '../courses/course-type.entity.js';
import { Location } from '../locations/location.entity.js';
import { SystemModule } from '../system/system.module.js';
import { Cohort } from './cohort.entity.js';
import { CurriculumModulePrerequisite } from './curriculum-module-prerequisite.entity.js';
import { CurriculumModule } from './curriculum-module.entity.js';
import {
  CohortsController,
  CurriculumModulesController,
} from './curriculum.controller.js';
import { CurriculumService } from './curriculum.service.js';

/** Named `CurriculumDomainModule` so it does not clash with the `CurriculumModule` entity. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      CurriculumModule,
      CurriculumModulePrerequisite,
      Cohort,
      // Read-only here: reference validation.
      CourseType,
      Location,
    ]),
    SystemModule,
  ],
  controllers: [CurriculumModulesController, CohortsController],
  providers: [CurriculumService],
  exports: [TypeOrmModule, CurriculumService],
})
export class CurriculumDomainModule {}
