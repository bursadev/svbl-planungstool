import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Timestamps } from '../database/base.entity.js';
import { Location } from '../locations/location.entity.js';
import { Instructor } from './instructor.entity.js';

/**
 * Link table: the further Einsatzstandorte of an instructor, after the
 * Heimstandort (`instructor.homeLocationId`, 1st place). `position` 2, 3, …
 * orders them; planning prefers a listed site over one that is not listed.
 */
@Entity()
export class InstructorLocation extends Timestamps {
  @PrimaryColumn('uuid')
  instructorId: string;

  @ManyToOne(() => Instructor, (instructor) => instructor.extraLocations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'instructor_id' })
  instructor: Relation<Instructor>;

  @PrimaryColumn('uuid')
  locationId: string;

  @ManyToOne(() => Location, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'location_id' })
  location: Relation<Location>;

  /** 2 for the second Einsatzstandort, 3 for the third, … */
  @Column('smallint')
  position: number;
}
