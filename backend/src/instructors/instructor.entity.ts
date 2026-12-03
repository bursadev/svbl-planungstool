import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import {
  EMPLOYMENT_TYPE_ENUM,
  EmploymentType,
  INSTRUCTOR_STATUS_ENUM,
  InstructorStatus,
  LANGUAGE_ENUM,
  Language,
} from '../database/enums.js';
import { Location } from '../locations/location.entity.js';
import { Availability } from './availability.entity.js';
import { InstructorLocation } from './instructor-location.entity.js';
import { InstructorQualification } from './instructor-qualification.entity.js';
import { ReviewState } from '../database/review-state.js';

/**
 * Ausbilder (Ausbildner, Instruktor): an employee or freelancer who teaches.
 * `taught` and `teach` from the prototype are derived from assignments.
 */
@Entity()
@Index(['lastName', 'firstName'])
export class Instructor extends BaseEntity {
  @Column('text')
  firstName: string;

  @Column('text')
  lastName: string;

  @Column({ type: 'text', nullable: true })
  email: string | null;

  @Column({ type: 'text', nullable: true })
  phone: string | null;

  @Column({
    type: 'enum',
    enum: EmploymentType,
    enumName: EMPLOYMENT_TYPE_ENUM,
  })
  employmentType: EmploymentType;

  /** Heimstandort: the 1st Einsatzstandort; further ones in `extraLocations`. */
  @Column('uuid')
  homeLocationId: string;

  @ManyToOne(() => Location, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'home_location_id' })
  homeLocation: Relation<Location>;

  @Column({
    type: 'enum',
    enum: Language,
    enumName: LANGUAGE_ENUM,
    array: true,
  })
  languages: Language[];

  @Column({
    type: 'enum',
    enum: InstructorStatus,
    enumName: INSTRUCTOR_STATUS_ENUM,
    default: InstructorStatus.Active,
  })
  status: InstructorStatus;

  @OneToMany(() => InstructorLocation, (l) => l.instructor)
  extraLocations: Relation<InstructorLocation>[];

  @OneToMany(() => InstructorQualification, (q) => q.instructor)
  qualifications: Relation<InstructorQualification>[];

  @OneToMany(() => Availability, (a) => a.instructor)
  availabilities: Relation<Availability>[];

  /** Prüfung of the row (see `ReviewState`). */
  @Column(() => ReviewState, { prefix: 'review' })
  review: ReviewState;
}
