import { Check, Column, Entity, OneToMany, type Relation } from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import {
  COURSE_KIND_ENUM,
  CourseKind,
  LANGUAGE_ENUM,
  Language,
} from '../database/enums.js';
import { CourseTypeDevice } from './course-type-device.entity.js';
import { CourseTypeQualification } from './course-type-qualification.entity.js';
import { ReviewState } from '../database/review-state.js';

/** Kurstyp: the template that says what a course is; instantiated by courses. */
@Entity()
@Check('"duration_days" > 0')
@Check('"max_participants" > 0')
export class CourseType extends BaseEntity {
  @Column({ type: 'text', unique: true })
  code: string;

  @Column('text')
  name: string;

  @Column({ type: 'enum', enum: CourseKind, enumName: COURSE_KIND_ENUM })
  kind: CourseKind;

  @Column('smallint')
  durationDays: number;

  @Column({ type: 'boolean', default: false })
  maySpanWeeks: boolean;

  @Column({
    type: 'enum',
    enum: Language,
    enumName: LANGUAGE_ENUM,
    array: true,
  })
  languages: Language[];

  @Column({ type: 'smallint', nullable: true })
  minParticipants: number | null;

  @Column('smallint')
  maxParticipants: number;

  @OneToMany(() => CourseTypeQualification, (x) => x.courseType)
  requiredQualifications: Relation<CourseTypeQualification>[];

  @OneToMany(() => CourseTypeDevice, (x) => x.courseType)
  requiredDevices: Relation<CourseTypeDevice>[];

  /** Prüfung of the row (see `ReviewState`). */
  @Column(() => ReviewState, { prefix: 'review' })
  review: ReviewState;
}
