import { Column, Entity, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { BaseEntity } from '../database/base.entity.js';
import { Location } from '../locations/location.entity.js';
import { DeviceType } from './device-type.entity.js';

/** Gerät: one physical machine (forklift, aerial platform, crane) at a Standort. */
@Entity()
export class Device extends BaseEntity {
  @Column('uuid')
  deviceTypeId: string;

  @ManyToOne(() => DeviceType, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'device_type_id' })
  deviceType: Relation<DeviceType>;

  @Column('uuid')
  locationId: string;

  @ManyToOne(() => Location, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'location_id' })
  location: Relation<Location>;

  /** «Interne Nr.»: the Standort's own number, e.g. «5» or «S1»; not unique. */
  @Column({ type: 'text', nullable: true })
  internalNumber: string | null;

  /** «Hersteller / Modell», e.g. «Linde R10B-01». */
  @Column({ type: 'text', nullable: true })
  model: string | null;

  /** «Li-Ionen»: lithium-ion battery. */
  @Column({ type: 'boolean', default: false })
  lithiumIon: boolean;
}
