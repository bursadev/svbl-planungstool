import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { Enrollment } from '../apprentices/enrollment.entity.js';
import { Cohort } from '../curriculum/cohort.entity.js';
import { BaseEntity } from '../database/base.entity.js';
import {
  COURSE_STATUS_ENUM,
  CourseStatus,
  LANGUAGE_ENUM,
  Language,
} from '../database/enums.js';
import { Location } from '../locations/location.entity.js';
import { Demand } from '../planning/demand.entity.js';
import { PlanningRun } from '../planning/planning-run.entity.js';
import { Assignment } from './assignment.entity.js';
import { CourseDay } from './course-day.entity.js';
import { CourseType } from './course-type.entity.js';
import { ReviewState } from '../database/review-state.js';

/** What the search of a planning run decided for the course, kept for the planner to read. */
export interface CoursePlanning {
  /** Total score of the chosen path (0–100); null while the course has no dates. */
  score: number | null;
  /** The weighted criteria behind the score, per level of the search. */
  parts: { level: string; label: string; weight: number; value: number }[];
  /** Plain reasons of the slot («Raum T1 reserviert», «Schultag Mo ausgespart»). */
  reasons: string[];
  /** Soft warnings that did not stop the placement («kein freier Ausbilder in dieser Woche»). */
  warnings: string[];
  /** Why nobody could be assigned; null when staffed or not yet tried. */
  staffingIssue: string | null;
}

/**
 * Kurs, Durchführung: a scheduled instance of a course type. Start and end
 * are derived from its days (`min/max(course_day.held_on)`). A draft without days is a course the
 * plan needs but has not scheduled yet.
 */
@Entity()
@Index(['locationId'])
@Index(['courseTypeId'])
@Index(['status'])
@Index(['cohortId'])
@Check('"capacity" > 0')
export class Course extends BaseEntity {
  @Column('uuid')
  courseTypeId: string;

  @ManyToOne(() => CourseType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_type_id' })
  courseType: Relation<CourseType>;

  @Column('uuid')
  locationId: string;

  @ManyToOne(() => Location, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'location_id' })
  location: Relation<Location>;

  @Column({ type: 'enum', enum: Language, enumName: LANGUAGE_ENUM })
  language: Language;

  @Column({ type: 'uuid', nullable: true })
  cohortId: string | null;

  @ManyToOne(() => Cohort, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cohort_id' })
  cohort: Relation<Cohort> | null;

  @Column({ type: 'uuid', nullable: true })
  demandId: string | null;

  @ManyToOne(() => Demand, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'demand_id' })
  demand: Relation<Demand> | null;

  @Column({ type: 'uuid', nullable: true })
  planningRunId: string | null;

  @ManyToOne(() => PlanningRun, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'planning_run_id' })
  planningRun: Relation<PlanningRun> | null;

  @Column('smallint')
  capacity: number;

  @Column({
    type: 'enum',
    enum: CourseStatus,
    enumName: COURSE_STATUS_ENUM,
    default: CourseStatus.Planned,
  })
  status: CourseStatus;

  @Column({ type: 'boolean', default: false })
  published: boolean;

  @Column({ type: 'text', nullable: true })
  planningIssue: string | null;

  /** Reference of the course in OdAOrg. */
  @Column({ type: 'text', nullable: true })
  externalRef: string | null;

  /** The course's designation in OdAOrg («üK1.1 EBA D MUT 2026-MO/MI-1 · Gruppe 64491»). */
  @Column({ type: 'text', nullable: true })
  label: string | null;

  /** How the planning run placed and staffed the course: the scores and reasons of the search. */
  @Column({ type: 'jsonb', nullable: true })
  planning: CoursePlanning | null;

  @OneToMany(() => CourseDay, (d) => d.course)
  days: Relation<CourseDay>[];

  @OneToMany(() => Assignment, (a) => a.course)
  assignments: Relation<Assignment>[];

  @OneToMany(() => Enrollment, (e) => e.course)
  enrollments: Relation<Enrollment>[];

  /** Prüfung of the row (see `ReviewState`). */
  @Column(() => ReviewState, { prefix: 'review' })
  review: ReviewState;
}
