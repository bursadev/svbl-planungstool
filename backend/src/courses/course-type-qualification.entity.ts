import {
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Timestamps } from '../database/base.entity.js';
import { Qualification } from '../instructors/qualification.entity.js';
import { CourseType } from './course-type.entity.js';

/** Qualifikation an Ausbilder needs to teach a course type (Kurstyp). */
@Entity()
export class CourseTypeQualification extends Timestamps {
  @PrimaryColumn('uuid')
  courseTypeId: string;

  @ManyToOne(
    () => CourseType,
    (courseType) => courseType.requiredQualifications,
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'course_type_id' })
  courseType: Relation<CourseType>;

  @PrimaryColumn('uuid')
  qualificationId: string;

  @ManyToOne(() => Qualification, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'qualification_id' })
  qualification: Relation<Qualification>;
}
