import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import { ReviewState } from '../database/review-state.js';

/** Gerätetyp: a kind of equipment a course needs, e.g. «GG» Gegengewichtsstapler. */
@Entity()
export class DeviceType extends BaseEntity {
  @Column({ type: 'text', unique: true })
  code: string;

  @Column('text')
  name: string;

  /** Prüfung of the row (see `ReviewState`). */
  @Column(() => ReviewState, { prefix: 'review' })
  review: ReviewState;
}
