import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  Unique,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import { SchoolClassDay } from './school-class-day.entity.js';
import { VocationalSchool } from './vocational-school.entity.js';

/**
 * Schulklasse: a class at a vocational school; its school days block ÜK days
 * for its apprentices. Its Jahrgang is the one of its learners.
 */
@Entity()
@Unique(['vocationalSchoolId', 'code'])
export class SchoolClass extends BaseEntity {
  @Column('uuid')
  vocationalSchoolId: string;

  @ManyToOne(() => VocationalSchool, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'vocational_school_id' })
  vocationalSchool: Relation<VocationalSchool>;

  @Column('text')
  code: string;

  @OneToMany(() => SchoolClassDay, (day) => day.schoolClass)
  days: Relation<SchoolClassDay>[];
}
