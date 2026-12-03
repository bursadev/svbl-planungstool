import { Column, Entity, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import { LANGUAGE_ENUM, Language } from '../database/enums.js';
import { Location } from '../locations/location.entity.js';
import { ReviewState } from '../database/review-state.js';

/**
 * Berufsschule: the school an apprentice attends. The planning run reads two
 * things of it: the ÜK-Standort its learners go to and its teaching language.
 */
@Entity()
export class VocationalSchool extends BaseEntity {
  /** Also the key of the CSV import, hence unique. */
  @Column({ type: 'text', unique: true })
  name: string;

  /** Teaching language: the language of the courses its learners attend. */
  @Column({ type: 'enum', enum: Language, enumName: LANGUAGE_ENUM })
  language: Language;

  /** ÜK-Standort of the school's learners (about 20 schools map onto 5 centres). */
  @Column('uuid')
  nearestLocationId: string;

  @ManyToOne(() => Location, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nearest_location_id' })
  nearestLocation: Relation<Location>;

  /** Archived schools leave the list; a school with classes or learners can only be archived. */
  @Column({ type: 'boolean', default: true })
  active: boolean;

  /** Prüfung of the row (see `ReviewState`). */
  @Column(() => ReviewState, { prefix: 'review' })
  review: ReviewState;
}
