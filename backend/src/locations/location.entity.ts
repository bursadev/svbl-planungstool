import { Column, Entity, OneToMany, type Relation } from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import { LANGUAGE_ENUM, Language } from '../database/enums.js';
import { Room } from './room.entity.js';
import { ReviewState } from '../database/review-state.js';

/** Standort: a training centre where courses run, with its rooms. */
@Entity()
export class Location extends BaseEntity {
  @Column({ type: 'text', unique: true })
  code: string;

  @Column('text')
  name: string;

  @Column({ type: 'enum', enum: Language, enumName: LANGUAGE_ENUM })
  languageRegion: Language;

  /** Whether inter-company courses (ÜK) run here; the others host adult courses only. */
  @Column({ type: 'boolean', default: false })
  hostsUk: boolean;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @OneToMany(() => Room, (room) => room.location)
  rooms: Relation<Room>[];

  /** Prüfung of the row (see `ReviewState`). */
  @Column(() => ReviewState, { prefix: 'review' })
  review: ReviewState;
}
