import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { Location } from '../locations/location.entity.js';
import { AuditService, snapshot } from '../system/audit.service.js';
import { DeviceType } from './device-type.entity.js';
import { Device } from './device.entity.js';
import type {
  CreateDeviceDto,
  ListDevicesQuery,
  UpdateDeviceDto,
} from './dto/device.dto.js';

export interface DeviceRow {
  id: string;
  deviceType: Pick<DeviceType, 'id' | 'code' | 'name'>;
  location: Pick<Location, 'id' | 'code' | 'name'>;
  internalNumber: string | null;
  model: string | null;
  lithiumIon: boolean;
}

/** The columns a DTO sets; empty text means «not set». */
function columnsOf(dto: UpdateDeviceDto): Partial<Device> {
  const columns: Partial<Device> = {};
  if (dto.deviceTypeId !== undefined) columns.deviceTypeId = dto.deviceTypeId;
  if (dto.locationId !== undefined) columns.locationId = dto.locationId;
  if (dto.internalNumber !== undefined) {
    columns.internalNumber = dto.internalNumber?.trim() || null;
  }
  if (dto.model !== undefined) columns.model = dto.model?.trim() || null;
  if (dto.lithiumIon !== undefined) columns.lithiumIon = dto.lithiumIon;
  return columns;
}

@Injectable()
export class DevicesService {
  constructor(
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    @InjectRepository(DeviceType)
    private readonly types: Repository<DeviceType>,
    @InjectRepository(Location)
    private readonly locations: Repository<Location>,
    private readonly audit: AuditService,
  ) {}

  /** Devices sorted by Standort, type code and internal number. */
  async list(query: ListDevicesQuery = {}): Promise<DeviceRow[]> {
    const qb = this.devices
      .createQueryBuilder('d')
      .innerJoinAndSelect('d.deviceType', 'deviceType')
      .innerJoinAndSelect('d.location', 'location')
      .orderBy('location.name')
      .addOrderBy('deviceType.code')
      // Numeric numbers first and in numeric order, then the rest («S1», «D3»).
      .addOrderBy(
        `CASE WHEN d.internal_number ~ '^[0-9]+$' THEN lpad(d.internal_number, 10, '0') ELSE d.internal_number END`,
        'ASC',
        'NULLS LAST',
      )
      .addOrderBy('d.model');
    if (query.locationId) {
      qb.andWhere('d.locationId = :locationId', {
        locationId: query.locationId,
      });
    }
    if (query.deviceTypeId) {
      qb.andWhere('d.deviceTypeId = :deviceTypeId', {
        deviceTypeId: query.deviceTypeId,
      });
    }
    return (await qb.getMany()).map(toRow);
  }

  async get(id: string): Promise<DeviceRow> {
    return toRow(await this.load(id));
  }

  async create(dto: CreateDeviceDto, actor: AuthUser): Promise<DeviceRow> {
    await this.assertRefs(dto.deviceTypeId, dto.locationId);
    const device = await this.devices.save(
      this.devices.create({
        internalNumber: null,
        model: null,
        ...columnsOf(dto),
      }),
    );
    const row = await this.get(device.id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'device',
      entityId: device.id,
      action: 'create',
      after: snapshot(device),
      summary: `hat Gerät «${label(row)}» in ${row.location.name} angelegt`,
    });
    return row;
  }

  async update(
    id: string,
    dto: UpdateDeviceDto,
    actor: AuthUser,
  ): Promise<DeviceRow> {
    const device = await this.load(id);
    await this.assertRefs(dto.deviceTypeId, dto.locationId);
    const before = snapshot(device);
    await this.devices.update(id, columnsOf(dto));
    const after = await this.load(id);
    const row = toRow(after);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'device',
      entityId: id,
      action: 'update',
      before,
      after: snapshot(after),
      summary: `hat Gerät «${label(row)}» in ${row.location.name} geändert`,
    });
    return row;
  }

  async remove(id: string, actor: AuthUser): Promise<void> {
    const device = await this.load(id);
    await this.devices.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'device',
      entityId: id,
      action: 'delete',
      before: snapshot(device),
      summary: `hat Gerät «${label(toRow(device))}» in ${device.location.name} gelöscht`,
    });
  }

  private async load(id: string): Promise<Device> {
    const device = await this.devices.findOne({
      where: { id },
      relations: { deviceType: true, location: true },
    });
    if (!device) throw new NotFoundException('Gerät nicht gefunden.');
    return device;
  }

  private async assertRefs(
    deviceTypeId?: string,
    locationId?: string,
  ): Promise<void> {
    if (deviceTypeId && !(await this.types.existsBy({ id: deviceTypeId }))) {
      throw new BadRequestException('Unbekannter Gerätetyp.');
    }
    if (locationId && !(await this.locations.existsBy({ id: locationId }))) {
      throw new BadRequestException('Unbekannter Standort.');
    }
  }
}

function toRow(d: Device): DeviceRow {
  return {
    id: d.id,
    deviceType: {
      id: d.deviceType.id,
      code: d.deviceType.code,
      name: d.deviceType.name,
    },
    location: {
      id: d.location.id,
      code: d.location.code,
      name: d.location.name,
    },
    internalNumber: d.internalNumber,
    model: d.model,
    lithiumIon: d.lithiumIon,
  };
}

/** «GG 5», or «GG Linde» without a number. */
function label(d: DeviceRow): string {
  return [d.deviceType.code, d.internalNumber ?? d.model]
    .filter(Boolean)
    .join(' ');
}
