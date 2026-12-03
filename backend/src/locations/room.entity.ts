import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  Unique,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import { ROOM_PURPOSE_ENUM, RoomPurpose } from '../database/enums.js';
import { Location } from './location.entity.js';

/** Raum at a location, suitable for theory, practice or both. */
@Entity()
@Unique(['locationId', 'name'])
export class Room extends BaseEntity {
  @Column('uuid')
  locationId: string;

  @ManyToOne(() => Location, (location) => location.rooms, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'location_id' })
  location: Relation<Location>;

  @Column('text')
  name: string;

  /** «Geeignet für»: Theorie, Praxis or both; at least one. */
  @Column({
    type: 'enum',
    enum: RoomPurpose,
    enumName: ROOM_PURPOSE_ENUM,
    array: true,
  })
  purposes: RoomPurpose[];

  @Column({ type: 'smallint', nullable: true })
  capacity: number | null;

  @Column({ type: 'boolean', default: true })
  active: boolean;
}
