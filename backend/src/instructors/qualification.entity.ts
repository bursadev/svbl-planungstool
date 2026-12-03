import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import { ReviewState } from '../database/review-state.js';

/**
 * Qualifikation: what an Ausbilder must hold to teach a course type or to work
 * with a device type, e.g. «Staplerfahrer-Ausbildner Kat. R1 und R2» or
 * «IPAF - Trainer». Replaces the former skills and certificate types.
 */
@Entity()
export class Qualification extends BaseEntity {
  @Column({ type: 'text', unique: true })
  name: string;

  /**
   * How many years a qualification stays valid once obtained; null: it does
   * not expire. Only a default for «gültig bis» of an Ausbilder.
   */
  @Column({ type: 'smallint', nullable: true })
  validityYears: number | null;

  /** Prüfung of the row (see `ReviewState`). */
  @Column(() => ReviewState, { prefix: 'review' })
  review: ReviewState;
}
