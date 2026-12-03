import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';

/** Gerätetyp: a kind of equipment a course needs, e.g. «GG» Gegengewichtsstapler. */
@Entity()
export class DeviceType extends BaseEntity {
  @Column({ type: 'text', unique: true })
  code: string;

  @Column('text')
  name: string;
}
