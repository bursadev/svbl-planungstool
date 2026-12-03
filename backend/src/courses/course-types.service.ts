import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { applySearch, pageOf, type Page } from '../common/list-query.js';
import { CurriculumModule } from '../curriculum/curriculum-module.entity.js';
import { DeviceType } from '../devices/device-type.entity.js';
import { Qualification } from '../instructors/qualification.entity.js';
import { AuditService, snapshot } from '../system/audit.service.js';
import { CourseTypeDevice } from './course-type-device.entity.js';
import { CourseTypeQualification } from './course-type-qualification.entity.js';
import { CourseType } from './course-type.entity.js';
import type {
  CreateCourseTypeDto,
  ListCourseTypesQuery,
  ReplaceRequirementsDto,
  UpdateCourseTypeDto,
} from './dto/course-type.dto.js';
import { reviewView, type ReviewView } from '../database/review-state.js';

/** A course type as the catalogue shows it: with its requirements and curriculum slot. */
export interface CourseTypeView {
  review: ReviewView;
  id: string;
  code: string;
  name: string;
  kind: CourseType['kind'];
  durationDays: number;
  maySpanWeeks: boolean;
  languages: CourseType['languages'];
  minParticipants: number | null;
  maxParticipants: number;
  requiredQualifications: Pick<Qualification, 'id' | 'name'>[];
  requiredDevices: {
    deviceType: Pick<DeviceType, 'id' | 'code' | 'name'>;
    quantity: number;
  }[];
  curriculumModule: {
    id: string;
    track: CurriculumModule['track'];
    semester: number;
    sequence: number;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class CourseTypesService {
  constructor(
    @InjectRepository(CourseType)
    private readonly types: Repository<CourseType>,
    @InjectRepository(CurriculumModule)
    private readonly modules: Repository<CurriculumModule>,
    @InjectRepository(Qualification)
    private readonly qualifications: Repository<Qualification>,
    @InjectRepository(DeviceType)
    private readonly deviceTypes: Repository<DeviceType>,
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  /**
   * Course types with requirements and curriculum slot, filtered and (with
   * `page`) paged; the total goes into `X-Total-Count`. `q` matches code
   * and name, word by word and ignoring accents. `track` is the Lehrgang of
   * the type's Bildungsplan module.
   */
  async list(query: ListCourseTypesQuery = {}): Promise<Page<CourseTypeView>> {
    const qb = this.types
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.requiredQualifications', 'rq')
      .leftJoinAndSelect('rq.qualification', 'qualification')
      .leftJoinAndSelect('t.requiredDevices', 'rd')
      .leftJoinAndSelect('rd.deviceType', 'deviceType');
    applySearch(qb, ['t.code', 't.name'], query.q);
    if (query.kind) qb.andWhere('t.kind = :kind', { kind: query.kind });
    if (query.track === 'none') {
      qb.andWhere(
        'NOT EXISTS (SELECT 1 FROM curriculum_module m WHERE m.course_type_id = t.id)',
      );
    } else if (query.track) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM curriculum_module m WHERE m.course_type_id = t.id AND m.track = :track)',
        { track: query.track },
      );
    }
    if (query.language) {
      qb.andWhere(':language = ANY(t.languages)', { language: query.language });
    }
    const page = await pageOf(
      qb,
      query,
      { code: 't.code', name: 't.name', duration: 't.durationDays' },
      'code',
      't.id',
    );
    const modules = page.items.length
      ? await this.modules.findBy({
          courseTypeId: In(page.items.map((t) => t.id)),
        })
      : [];
    const moduleOf = new Map(modules.map((m) => [m.courseTypeId, m]));
    return {
      items: page.items.map((t) => this.toView(t, moduleOf.get(t.id) ?? null)),
      total: page.total,
    };
  }

  async get(id: string): Promise<CourseTypeView> {
    const type = await this.load(id);
    const module = await this.modules.findOneBy({ courseTypeId: id });
    return this.toView(type, module);
  }

  async create(
    dto: CreateCourseTypeDto,
    actor: AuthUser,
  ): Promise<CourseTypeView> {
    const { requirements, ...fields } = dto;
    assertParticipants(fields.minParticipants, fields.maxParticipants);
    if (requirements) await this.assertRequirements(requirements);
    const type = this.types.create(fields);
    await this.types.save(type);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'course_type',
      entityId: type.id,
      action: 'create',
      after: snapshot(type),
      summary: `hat Kurstyp «${type.code} ${type.name}» angelegt`,
    });
    if (requirements) {
      return this.replaceRequirements(type.id, requirements, actor);
    }
    return this.get(type.id);
  }

  async update(
    id: string,
    dto: UpdateCourseTypeDto,
    actor: AuthUser,
  ): Promise<CourseTypeView> {
    const { requirements, ...fields } = dto;
    const type = await this.load(id);
    const before = snapshot(type);
    this.types.merge(type, fields);
    assertParticipants(type.minParticipants, type.maxParticipants);
    if (requirements) await this.assertRequirements(requirements);
    await this.types.save(type);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'course_type',
      entityId: id,
      action: 'update',
      before,
      after: snapshot(type),
      summary: `hat Kurstyp «${type.code} ${type.name}» geändert`,
    });
    if (requirements) return this.replaceRequirements(id, requirements, actor);
    return this.get(id);
  }

  async remove(id: string, actor: AuthUser): Promise<void> {
    const type = await this.load(id);
    await this.types.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'course_type',
      entityId: id,
      action: 'delete',
      before: snapshot(type),
      summary: `hat Kurstyp «${type.code} ${type.name}» gelöscht`,
    });
  }

  /** Replaces the required qualifications and device types (with quantity). */
  async replaceRequirements(
    id: string,
    dto: ReplaceRequirementsDto,
    actor: AuthUser,
  ): Promise<CourseTypeView> {
    const type = await this.load(id);
    const qualificationIds = [...new Set(dto.qualificationIds)];
    const devices = new Map(
      dto.devices.map((d) => [d.deviceTypeId, d.quantity]),
    );
    await this.assertRequirements(dto);

    await this.ds.transaction(async (em) => {
      await em.delete(CourseTypeQualification, { courseTypeId: id });
      await em.delete(CourseTypeDevice, { courseTypeId: id });
      if (qualificationIds.length) {
        await em.insert(
          CourseTypeQualification,
          qualificationIds.map((qualificationId) => ({
            courseTypeId: id,
            qualificationId,
          })),
        );
      }
      if (devices.size) {
        await em.insert(
          CourseTypeDevice,
          [...devices].map(([deviceTypeId, quantity]) => ({
            courseTypeId: id,
            deviceTypeId,
            quantity,
          })),
        );
      }
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'course_type',
      entityId: id,
      action: 'replace_requirements',
      before: {
        qualificationIds: type.requiredQualifications.map(
          (q) => q.qualificationId,
        ),
        devices: type.requiredDevices.map((d) => ({
          deviceTypeId: d.deviceTypeId,
          quantity: d.quantity,
        })),
      },
      after: { qualificationIds, devices: dto.devices },
      summary: `hat die Anforderungen von Kurstyp «${type.code}» gesetzt`,
    });
    return this.get(id);
  }

  private readonly relations = {
    requiredQualifications: { qualification: true },
    requiredDevices: { deviceType: true },
  } as const;

  private async load(id: string): Promise<CourseType> {
    const type = await this.types.findOne({
      where: { id },
      relations: this.relations,
    });
    if (!type) throw new NotFoundException('Kurstyp nicht gefunden.');
    return type;
  }

  /** Refuses unknown qualifications and device types before anything is written. */
  private async assertRequirements(dto: ReplaceRequirementsDto): Promise<void> {
    await this.assertAll(
      this.qualifications,
      [...new Set(dto.qualificationIds)],
      'Unbekannte Qualifikation.',
    );
    await this.assertAll(
      this.deviceTypes,
      [...new Set(dto.devices.map((d) => d.deviceTypeId))],
      'Unbekannter Gerätetyp.',
    );
  }

  private async assertAll<T extends { id: string }>(
    repo: Repository<T>,
    ids: string[],
    message: string,
  ): Promise<void> {
    if (!ids.length) return;
    const count = await repo.countBy({ id: In(ids) } as never);
    if (count !== ids.length) throw new BadRequestException(message);
  }

  private toView(
    t: CourseType,
    module: CurriculumModule | null,
  ): CourseTypeView {
    return {
      id: t.id,
      review: reviewView(t.review),
      code: t.code,
      name: t.name,
      kind: t.kind,
      durationDays: t.durationDays,
      maySpanWeeks: t.maySpanWeeks,
      languages: t.languages,
      minParticipants: t.minParticipants,
      maxParticipants: t.maxParticipants,
      requiredQualifications: (t.requiredQualifications ?? [])
        .map((q) => ({ id: q.qualification.id, name: q.qualification.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      requiredDevices: (t.requiredDevices ?? [])
        .map((d) => ({
          deviceType: {
            id: d.deviceType.id,
            code: d.deviceType.code,
            name: d.deviceType.name,
          },
          quantity: d.quantity,
        }))
        .sort((a, b) => a.deviceType.code.localeCompare(b.deviceType.code)),
      curriculumModule: module
        ? {
            id: module.id,
            track: module.track,
            semester: module.semester,
            sequence: module.sequence,
          }
        : null,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    };
  }
}

function assertParticipants(min: number | null | undefined, max: number): void {
  if (min != null && min > max) {
    throw new BadRequestException(
      'Die Mindestteilnehmerzahl liegt über dem Maximum.',
    );
  }
}
