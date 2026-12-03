import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository, type FindOptionsWhere } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { CourseType } from '../courses/course-type.entity.js';
import { CourseKind } from '../database/enums.js';
import { Location } from '../locations/location.entity.js';
import { AuditService, snapshot } from '../system/audit.service.js';
import { Cohort } from './cohort.entity.js';
import { CurriculumModulePrerequisite } from './curriculum-module-prerequisite.entity.js';
import { CurriculumModule } from './curriculum-module.entity.js';
import type {
  CreateCurriculumModuleDto,
  ListModulesQuery,
  UpdateCurriculumModuleDto,
} from './dto/curriculum.dto.js';
import { reviewView, type ReviewView } from '../database/review-state.js';

type CourseTypeRef = Pick<CourseType, 'id' | 'code' | 'name' | 'durationDays'>;

export interface CurriculumModuleView {
  review: ReviewView;
  id: string;
  track: CurriculumModule['track'];
  semester: number;
  sequence: number;
  courseType: CourseTypeRef;
  prerequisites: { id: string; code: string; name: string }[];
}

@Injectable()
export class CurriculumService {
  constructor(
    @InjectRepository(CurriculumModule)
    private readonly modules: Repository<CurriculumModule>,
    @InjectRepository(CurriculumModulePrerequisite)
    private readonly prerequisites: Repository<CurriculumModulePrerequisite>,
    @InjectRepository(Cohort) private readonly cohorts: Repository<Cohort>,
    @InjectRepository(CourseType)
    private readonly courseTypes: Repository<CourseType>,
    @InjectRepository(Location)
    private readonly locations: Repository<Location>,
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  // --- Modules ------------------------------------------------------------

  async listModules(query: ListModulesQuery): Promise<CurriculumModuleView[]> {
    const where: FindOptionsWhere<CurriculumModule> = {};
    if (query.track) where.track = query.track;
    const modules = await this.modules.find({
      where,
      relations: { courseType: true },
      order: { track: 'ASC', semester: 'ASC', sequence: 'ASC' },
    });
    const links = await this.prerequisites.find({
      relations: { prerequisiteModule: { courseType: true } },
    });
    return modules.map((m) => toModuleView(m, links));
  }

  async getModule(id: string): Promise<CurriculumModuleView> {
    const module = await this.loadModule(id);
    const links = await this.prerequisites.find({
      where: { moduleId: id },
      relations: { prerequisiteModule: { courseType: true } },
    });
    return toModuleView(module, links);
  }

  async createModule(
    dto: CreateCurriculumModuleDto,
    actor: AuthUser,
  ): Promise<CurriculumModuleView> {
    await this.assertUkCourseType(dto.courseTypeId);
    const prerequisiteIds = [...new Set(dto.prerequisiteModuleIds ?? [])];
    await this.assertModules(prerequisiteIds, dto.track);
    const module = this.modules.create({
      track: dto.track,
      courseTypeId: dto.courseTypeId,
      semester: dto.semester,
      sequence: dto.sequence,
    });
    await this.ds.transaction(async (em) => {
      await em.save(module);
      if (prerequisiteIds.length) {
        await em.insert(
          CurriculumModulePrerequisite,
          prerequisiteIds.map((prerequisiteModuleId) => ({
            moduleId: module.id,
            prerequisiteModuleId,
          })),
        );
      }
    });
    const view = await this.getModule(module.id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'curriculum_module',
      entityId: module.id,
      action: 'create',
      after: { ...snapshot(module), prerequisiteModuleIds: prerequisiteIds },
      summary: `hat ÜK-Modul «${view.courseType.code}» (${dto.track.toUpperCase()}, Semester ${dto.semester}) angelegt`,
    });
    return view;
  }

  async updateModule(
    id: string,
    dto: UpdateCurriculumModuleDto,
    actor: AuthUser,
  ): Promise<CurriculumModuleView> {
    const module = await this.loadModule(id);
    const before = await this.getModule(id);
    const track = dto.track ?? module.track;
    if (dto.courseTypeId) await this.assertUkCourseType(dto.courseTypeId);
    const prerequisiteIds =
      dto.prerequisiteModuleIds === undefined
        ? undefined
        : [...new Set(dto.prerequisiteModuleIds)];
    if (prerequisiteIds) {
      if (prerequisiteIds.includes(id)) {
        throw new BadRequestException(
          'Ein Modul kann nicht sich selbst voraussetzen.',
        );
      }
      await this.assertModules(prerequisiteIds, track);
    }
    const { prerequisiteModuleIds: _ignored, ...columns } = dto;
    void _ignored;
    this.modules.merge(module, columns);
    await this.ds.transaction(async (em) => {
      await em.save(module);
      if (prerequisiteIds) {
        await em.delete(CurriculumModulePrerequisite, { moduleId: id });
        if (prerequisiteIds.length) {
          await em.insert(
            CurriculumModulePrerequisite,
            prerequisiteIds.map((prerequisiteModuleId) => ({
              moduleId: id,
              prerequisiteModuleId,
            })),
          );
        }
      }
    });
    const view = await this.getModule(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'curriculum_module',
      entityId: id,
      action: 'update',
      before: { ...before },
      after: { ...view },
      summary: `hat ÜK-Modul «${view.courseType.code}» geändert`,
    });
    return view;
  }

  async removeModule(id: string, actor: AuthUser): Promise<void> {
    const view = await this.getModule(id);
    await this.modules.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'curriculum_module',
      entityId: id,
      action: 'delete',
      before: { ...view },
      summary: `hat ÜK-Modul «${view.courseType.code}» gelöscht`,
    });
  }

  // --- Cohorts ------------------------------------------------------------

  listCohorts(): Promise<Cohort[]> {
    return this.cohorts.find({ order: { startYear: 'DESC', track: 'ASC' } });
  }

  // --- Helpers ------------------------------------------------------------

  private async loadModule(id: string): Promise<CurriculumModule> {
    const module = await this.modules.findOne({
      where: { id },
      relations: { courseType: true },
    });
    if (!module) throw new NotFoundException('ÜK-Modul nicht gefunden.');
    return module;
  }

  private async assertUkCourseType(courseTypeId: string): Promise<void> {
    const type = await this.courseTypes.findOneBy({ id: courseTypeId });
    if (!type) throw new BadRequestException('Unbekannter Kurstyp.');
    if (type.kind !== CourseKind.Uk) {
      throw new BadRequestException('Der Kurstyp ist kein ÜK.');
    }
  }

  private async assertModules(
    ids: string[],
    track: CurriculumModule['track'],
  ): Promise<void> {
    if (!ids.length) return;
    const found = await this.modules.findBy({ id: In(ids) });
    if (found.length !== ids.length)
      throw new BadRequestException('Unbekanntes Modul.');
    if (found.some((m) => m.track !== track)) {
      throw new BadRequestException(
        'Voraussetzungen müssen zum selben Lehrgang gehören.',
      );
    }
  }
}

function toModuleView(
  m: CurriculumModule,
  links: CurriculumModulePrerequisite[],
): CurriculumModuleView {
  return {
    id: m.id,
    review: reviewView(m.review),
    track: m.track,
    semester: m.semester,
    sequence: m.sequence,
    courseType: courseTypeRef(m.courseType),
    prerequisites: links
      .filter((l) => l.moduleId === m.id)
      .map((l) => ({
        id: l.prerequisiteModule.id,
        code: l.prerequisiteModule.courseType.code,
        name: l.prerequisiteModule.courseType.name,
      }))
      .sort((a, b) => a.code.localeCompare(b.code)),
  };
}

function courseTypeRef(t: CourseType): CourseTypeRef {
  return { id: t.id, code: t.code, name: t.name, durationDays: t.durationDays };
}
