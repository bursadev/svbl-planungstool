import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { Cohort } from '../curriculum/cohort.entity.js';
import { BaseEntity } from '../database/base.entity.js';
import { APPRENTICE_STATUS_ENUM, ApprenticeStatus } from '../database/enums.js';
import { Enrollment } from './enrollment.entity.js';
import { SchoolClass } from './school-class.entity.js';
import { VocationalSchool } from './vocational-school.entity.js';
import { ReviewState } from '../database/review-state.js';

/** Lernende: a person in EFZ or EBA training who attends ÜK. Track comes from the cohort, language from the school. */
@Entity()
@Index(['lastName', 'firstName'])
@Index(['cohortId'])
@Index(['schoolClassId'])
@Index(['vocationalSchoolId'])
export class Apprentice extends BaseEntity {
  /** The identity of a person across imports; empty until a source delivers it. */
  @Column({ type: 'text', nullable: true, unique: true })
  ahvNumber: string | null;

  @Column('text')
  firstName: string;

  @Column('text')
  lastName: string;

  /** `YYYY-MM-DD`; with the name, identifies a person in a school's file that has no AHV number or e-mail. */
  @Column({ type: 'date', nullable: true })
  birthDate: string | null;

  @Column({ type: 'text', nullable: true })
  email: string | null;

  @Column('uuid')
  cohortId: string;

  @ManyToOne(() => Cohort, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cohort_id' })
  cohort: Relation<Cohort>;

  @Column('uuid')
  vocationalSchoolId: string;

  @ManyToOne(() => VocationalSchool, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'vocational_school_id' })
  vocationalSchool: Relation<VocationalSchool>;

  @Column({ type: 'uuid', nullable: true })
  schoolClassId: string | null;

  @ManyToOne(() => SchoolClass, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'school_class_id' })
  schoolClass: Relation<SchoolClass> | null;

  @Column({
    type: 'enum',
    enum: ApprenticeStatus,
    enumName: APPRENTICE_STATUS_ENUM,
    default: ApprenticeStatus.Active,
  })
  status: ApprenticeStatus;

  @OneToMany(() => Enrollment, (enrollment) => enrollment.apprentice)
  enrollments: Relation<Enrollment>[];

  /** Prüfung of the row (see `ReviewState`). */
  @Column(() => ReviewState, { prefix: 'review' })
  review: ReviewState;
}
