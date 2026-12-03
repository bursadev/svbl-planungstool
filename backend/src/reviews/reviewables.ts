import type { EntityTarget, FindOptionsRelations } from 'typeorm';
import { Apprentice } from '../apprentices/apprentice.entity.js';
import { VocationalSchool } from '../apprentices/vocational-school.entity.js';
import { CourseType } from '../courses/course-type.entity.js';
import { Course } from '../courses/course.entity.js';
import { CurriculumModule } from '../curriculum/curriculum-module.entity.js';
import type { ReviewState } from '../database/review-state.js';
import { DeviceType } from '../devices/device-type.entity.js';
import { Instructor } from '../instructors/instructor.entity.js';
import { Qualification } from '../instructors/qualification.entity.js';
import { Location } from '../locations/location.entity.js';

interface Reviewable<T extends { id: string; review: ReviewState }> {
  entity: EntityTarget<T>;
  /** «Kurstyp», for the audit summary. */
  noun: string;
  relations?: FindOptionsRelations<T>;
  /** How the row is named in the audit summary and the dialog. */
  label: (row: T) => string;
}

function reviewable<T extends { id: string; review: ReviewState }>(
  r: Reviewable<T>,
): Reviewable<T> {
  return r;
}

/**
 * The Stammdaten with a Prüfung, keyed by the entity type the audit log uses. Adding one (e.g.
 * `school_class`) means: embed `ReviewState` in the entity, a migration, and an entry here.
 */
export const REVIEWABLES = {
  course: reviewable<Course>({
    entity: Course,
    noun: 'Kurs',
    relations: { courseType: true, location: true },
    label: (c) => `${c.courseType.code} · ${c.location.code}`,
  }),
  instructor: reviewable<Instructor>({
    entity: Instructor,
    noun: 'Ausbilder',
    label: (i) => `${i.lastName} ${i.firstName}`,
  }),
  apprentice: reviewable<Apprentice>({
    entity: Apprentice,
    noun: 'Lernende/n',
    label: (a) => `${a.lastName} ${a.firstName}`,
  }),
  vocational_school: reviewable<VocationalSchool>({
    entity: VocationalSchool,
    noun: 'Berufsschule',
    label: (s) => s.name,
  }),
  location: reviewable<Location>({
    entity: Location,
    noun: 'Standort',
    label: (l) => `${l.code} ${l.name}`,
  }),
  course_type: reviewable<CourseType>({
    entity: CourseType,
    noun: 'Kurstyp',
    label: (t) => `${t.code} ${t.name}`,
  }),
  curriculum_module: reviewable<CurriculumModule>({
    entity: CurriculumModule,
    noun: 'ÜK-Modul',
    relations: { courseType: true },
    label: (m) => `${m.courseType.code} ${m.courseType.name}`,
  }),
  qualification: reviewable<Qualification>({
    entity: Qualification,
    noun: 'Qualifikation',
    label: (q) => q.name,
  }),
  device_type: reviewable<DeviceType>({
    entity: DeviceType,
    noun: 'Gerätetyp',
    label: (t) => `${t.code} ${t.name}`,
  }),
} as const;

export type ReviewableType = keyof typeof REVIEWABLES;

export const REVIEWABLE_TYPES = Object.keys(REVIEWABLES) as ReviewableType[];
