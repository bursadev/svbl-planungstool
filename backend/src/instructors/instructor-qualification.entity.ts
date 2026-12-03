import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Timestamps } from '../database/base.entity.js';
import { Instructor } from './instructor.entity.js';
import { Qualification } from './qualification.entity.js';

/**
 * Link table: a qualification an Ausbilder holds. Valid / läuft ab / abgelaufen
 * is not stored; it is derived from `validUntil` per day.
 */
@Entity()
export class InstructorQualification extends Timestamps {
  @PrimaryColumn('uuid')
  instructorId: string;

  @ManyToOne(() => Instructor, (instructor) => instructor.qualifications, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'instructor_id' })
  instructor: Relation<Instructor>;

  @PrimaryColumn('uuid')
  qualificationId: string;

  @ManyToOne(() => Qualification, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'qualification_id' })
  qualification: Relation<Qualification>;

  /** Last day it is valid; null: it does not expire. */
  @Column({ type: 'date', nullable: true })
  validUntil: string | null;
}
