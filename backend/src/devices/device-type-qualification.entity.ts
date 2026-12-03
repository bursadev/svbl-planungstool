import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  Unique,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import { Qualification } from '../instructors/qualification.entity.js';
import { DeviceType } from './device-type.entity.js';

/** Gerätequalifikation: a qualification an Ausbilder needs for a device type. */
@Entity()
@Unique(['deviceTypeId', 'qualificationId'])
export class DeviceTypeQualification extends BaseEntity {
  @Column('uuid')
  deviceTypeId: string;

  @ManyToOne(() => DeviceType, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_type_id' })
  deviceType: Relation<DeviceType>;

  @Column('uuid')
  qualificationId: string;

  @ManyToOne(() => Qualification, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'qualification_id' })
  qualification: Relation<Qualification>;
}
