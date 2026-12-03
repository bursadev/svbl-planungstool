import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { applySearch, pageOf, type Page } from '../common/list-query.js';
import { Qualification } from '../instructors/qualification.entity.js';
import { AuditService, snapshot } from '../system/audit.service.js';
import { DeviceTypeQualification } from './device-type-qualification.entity.js';
import { DeviceType } from './device-type.entity.js';
import type {
  CreateDeviceTypeDto,
  ListDeviceTypesQuery,
  UpdateDeviceTypeDto,
} from './dto/device-type.dto.js';

/** A device type with the qualifications an Ausbilder needs for it. */
export type DeviceTypeView = DeviceType & {
  qualifications: Pick<Qualification, 'id' | 'name'>[];
};

/** A list row: the type plus how many Geräte of it exist. */
export type DeviceTypeRow = DeviceTypeView & { deviceCount: number };

@Injectable()
export class DeviceTypesService {
  constructor(
    @InjectRepository(DeviceType)
    private readonly types: Repository<DeviceType>,
    @InjectRepository(DeviceTypeQualification)
    private readonly links: Repository<DeviceTypeQualification>,
    @InjectRepository(Qualification)
    private readonly qualifications: Repository<Qualification>,
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  /**
   * Device types sorted by code, filtered and (with `page`) paged, with their
   * qualifications. `q` matches code and name, word by word and ignoring
   * accents.
   */
  async list(query: ListDeviceTypesQuery = {}): Promise<Page<DeviceTypeRow>> {
    const qb = this.types.createQueryBuilder('t');
    applySearch(qb, ['t.code', 't.name'], query.q);
    const page = await pageOf(
      qb,
      query,
      { code: 't.code', name: 't.name' },
      'code',
      't.id',
    );
    const ids = page.items.map((t) => t.id);
    const links = ids.length
      ? await this.links.find({
          where: { deviceTypeId: In(ids) },
          relations: { qualification: true },
        })
      : [];
    const counts: { id: string; n: string }[] = ids.length
      ? await this.ds.query(
          `SELECT device_type_id AS id, count(*) AS n FROM device WHERE device_type_id = ANY($1) GROUP BY 1`,
          [ids],
        )
      : [];
    const countOf = new Map(counts.map((c) => [c.id, Number(c.n)]));
    return {
      items: page.items.map((t) =>
        Object.assign(withQualifications(t, links), {
          deviceCount: countOf.get(t.id) ?? 0,
        }),
      ),
      total: page.total,
    };
  }

  async get(id: string): Promise<DeviceTypeView> {
    const type = await this.types.findOneBy({ id });
    if (!type) throw new NotFoundException('Gerätetyp nicht gefunden.');
    const links = await this.links.find({
      where: { deviceTypeId: id },
      relations: { qualification: true },
    });
    return withQualifications(type, links);
  }

  async create(
    dto: CreateDeviceTypeDto,
    actor: AuthUser,
  ): Promise<DeviceTypeView> {
    const type = await this.types.save(this.types.create(dto));
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'device_type',
      entityId: type.id,
      action: 'create',
      after: snapshot(type),
      summary: `hat Gerätetyp «${type.name}» angelegt`,
    });
    return this.get(type.id);
  }

  async update(
    id: string,
    dto: UpdateDeviceTypeDto,
    actor: AuthUser,
  ): Promise<DeviceTypeView> {
    const type = await this.get(id);
    const before = snapshot(type);
    this.types.merge(type, dto);
    await this.types.save(type);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'device_type',
      entityId: id,
      action: 'update',
      before,
      after: snapshot(type),
      summary: `hat Gerätetyp «${type.name}» geändert`,
    });
    return this.get(id);
  }

  async remove(id: string, actor: AuthUser): Promise<void> {
    const type = await this.get(id);
    await this.types.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'device_type',
      entityId: id,
      action: 'delete',
      before: snapshot(type),
      summary: `hat Gerätetyp «${type.name}» gelöscht`,
    });
  }

  /** Replaces the qualifications an Ausbilder needs for the device type. */
  async replaceQualifications(
    id: string,
    qualificationIds: string[],
    actor: AuthUser,
  ): Promise<DeviceTypeView> {
    const type = await this.get(id);
    const ids = [...new Set(qualificationIds)];
    const found = ids.length
      ? await this.qualifications.countBy({ id: In(ids) })
      : 0;
    if (found !== ids.length) {
      throw new BadRequestException('Unbekannte Qualifikation.');
    }
    await this.ds.transaction(async (em) => {
      await em.delete(DeviceTypeQualification, { deviceTypeId: id });
      if (ids.length) {
        await em.insert(
          DeviceTypeQualification,
          ids.map((qualificationId) => ({ deviceTypeId: id, qualificationId })),
        );
      }
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'device_type',
      entityId: id,
      action: 'replace_qualifications',
      before: { qualificationIds: type.qualifications.map((q) => q.id) },
      after: { qualificationIds: ids },
      summary: `hat die Qualifikationen für «${type.name}» gesetzt`,
    });
    return this.get(id);
  }
}

/** Attaches the qualifications of `links` that belong to the type. */
export function withQualifications(
  type: DeviceType,
  links: DeviceTypeQualification[],
): DeviceTypeView {
  return Object.assign(type, {
    qualifications: links
      .filter((l) => l.deviceTypeId === type.id)
      .map((l) => ({ id: l.qualification.id, name: l.qualification.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  });
}
