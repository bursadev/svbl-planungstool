import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import {
  applyArchive,
  applySearch,
  pageOf,
  type Page,
} from '../common/list-query.js';
import { Location } from '../locations/location.entity.js';
import { AuditService, snapshot } from '../system/audit.service.js';
import { Apprentice } from './apprentice.entity.js';
import type {
  CreateSchoolClassDto,
  CreateVocationalSchoolDto,
  ListVocationalSchoolsQuery,
  ReplaceSchoolClassDaysDto,
  UpdateSchoolClassDto,
  UpdateVocationalSchoolDto,
} from './dto/school.dto.js';
import { SchoolClassDay } from './school-class-day.entity.js';
import { SchoolClass } from './school-class.entity.js';
import { VocationalSchool } from './vocational-school.entity.js';

export interface SchoolClassView {
  id: string;
  code: string;
  /**
   * The Jahrgang of the class: the one most of its learners belong to (all of
   * them, in the OdAOrg data). Null for a class without learners.
   */
  cohort: { id: string; label: string } | null;
  days: Pick<SchoolClassDay, 'id' | 'schoolYearStart' | 'weekday'>[];
  /** Active learners. */
  apprenticeCount: number;
  /** Learners in any status: a class with learners cannot be deleted. */
  apprenticeTotal: number;
}

export interface SchoolClassDetail extends SchoolClassView {
  school: { id: string; name: string };
}

export interface VocationalSchoolView {
  id: string;
  name: string;
  language: VocationalSchool['language'];
  nearestLocation: Pick<Location, 'id' | 'code' | 'name'>;
  active: boolean;
  classes: SchoolClassView[];
  /** Active learners. */
  apprenticeCount: number;
  /** Learners in any status: a school with learners or classes can only be archived. */
  apprenticeTotal: number;
}

/** Learner counts per school and class, and the Jahrgang of each class. */
interface Counts {
  schools: Map<string, { active: number; total: number }>;
  classes: Map<string, { active: number; total: number }>;
  cohortOfClass: Map<string, { id: string; label: string }>;
}

@Injectable()
export class SchoolsService {
  constructor(
    @InjectRepository(VocationalSchool)
    private readonly schools: Repository<VocationalSchool>,
    @InjectRepository(SchoolClass)
    private readonly classes: Repository<SchoolClass>,
    @InjectRepository(SchoolClassDay)
    private readonly days: Repository<SchoolClassDay>,
    @InjectRepository(Apprentice)
    private readonly apprentices: Repository<Apprentice>,
    @InjectRepository(Location)
    private readonly locations: Repository<Location>,
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  /**
   * Schools with their classes, filtered and (with `page`) paged; the total
   * goes into `X-Total-Count`. `q` matches the name and the ÜK-Standort,
   * word by word and ignoring accents.
   */
  async list(
    query: ListVocationalSchoolsQuery = {},
  ): Promise<Page<VocationalSchoolView>> {
    const qb = this.schools
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.nearestLocation', 'loc');
    applySearch(qb, ['s.name', 'loc.code', 'loc.name'], query.q);
    applyArchive(qb, query.archive, 's.active');
    if (query.language) {
      qb.andWhere('s.language = :language', { language: query.language });
    }
    if (query.nearestLocationId) {
      qb.andWhere('s.nearestLocationId = :nearestLocationId', {
        nearestLocationId: query.nearestLocationId,
      });
    }
    const page = await pageOf(
      qb,
      query,
      { name: 's.name', location: 'loc.name' },
      'name',
      's.id',
    );
    const ids = page.items.map((s) => s.id);
    const classes = ids.length
      ? await this.classes.find({
          where: { vocationalSchoolId: In(ids) },
          relations: { days: true },
          order: { code: 'ASC', days: { weekday: 'ASC' } },
        })
      : [];
    const counts = await this.apprenticeCounts();
    return {
      total: page.total,
      items: page.items.map((s) =>
        this.toView(
          s,
          classes.filter((c) => c.vocationalSchoolId === s.id),
          counts,
        ),
      ),
    };
  }

  async get(id: string): Promise<VocationalSchoolView> {
    const school = await this.load(id);
    const classes = await this.classes.find({
      where: { vocationalSchoolId: id },
      relations: { days: true },
      order: { code: 'ASC', days: { weekday: 'ASC' } },
    });
    return this.toView(school, classes, await this.apprenticeCounts(id));
  }

  async create(
    dto: CreateVocationalSchoolDto,
    actor: AuthUser,
  ): Promise<VocationalSchoolView> {
    await this.assertLocation(dto.nearestLocationId);
    const school = this.schools.create(dto);
    await this.schools.save(school);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'vocational_school',
      entityId: school.id,
      action: 'create',
      after: snapshot(school),
      summary: `hat Berufsschule «${school.name}» angelegt`,
    });
    return this.get(school.id);
  }

  async update(
    id: string,
    dto: UpdateVocationalSchoolDto,
    actor: AuthUser,
  ): Promise<VocationalSchoolView> {
    const school = await this.load(id);
    if (dto.nearestLocationId) await this.assertLocation(dto.nearestLocationId);
    const before = snapshot(school);
    this.schools.merge(school, dto);
    await this.schools.save(school);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'vocational_school',
      entityId: id,
      action: 'update',
      before,
      after: snapshot(school),
      summary: `hat Berufsschule «${school.name}» geändert`,
    });
    return this.get(id);
  }

  /** Only an unused school can be deleted; one with classes or learners is archived instead. */
  async remove(id: string, actor: AuthUser): Promise<void> {
    const school = await this.load(id);
    const classes = await this.classes.countBy({ vocationalSchoolId: id });
    const learners = await this.apprentices.countBy({ vocationalSchoolId: id });
    if (classes || learners) {
      throw new ConflictException(
        `Die Berufsschule hat noch ${classes} Klassen und ${learners} Lernende. Archivieren Sie sie stattdessen.`,
      );
    }
    await this.schools.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'vocational_school',
      entityId: id,
      action: 'delete',
      before: snapshot(school),
      summary: `hat Berufsschule «${school.name}» gelöscht`,
    });
  }

  // --- Classes ------------------------------------------------------------

  async createClass(
    schoolId: string,
    dto: CreateSchoolClassDto,
    actor: AuthUser,
  ): Promise<SchoolClassView> {
    const school = await this.load(schoolId);
    const cls = this.classes.create({
      ...dtoColumns(dto),
      vocationalSchoolId: schoolId,
    });
    await this.classes.save(cls);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'school_class',
      entityId: cls.id,
      action: 'create',
      after: snapshot(cls),
      summary: `hat Klasse «${cls.code}» an ${school.name} angelegt`,
    });
    return this.getClass(cls.id);
  }

  async updateClass(
    id: string,
    dto: UpdateSchoolClassDto,
    actor: AuthUser,
  ): Promise<SchoolClassView> {
    const cls = await this.loadClass(id);
    const before = snapshot(cls);
    this.classes.merge(cls, dtoColumns(dto));
    await this.classes.save(cls);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'school_class',
      entityId: id,
      action: 'update',
      before,
      after: snapshot(cls),
      summary: `hat Klasse «${cls.code}» geändert`,
    });
    return this.getClass(id);
  }

  /** Only a class without learners can be deleted; its school days go with it. */
  async removeClass(id: string, actor: AuthUser): Promise<void> {
    const cls = await this.loadClass(id);
    const learners = await this.apprentices.countBy({ schoolClassId: id });
    if (learners) {
      throw new ConflictException(
        `Die Klasse hat noch ${learners} Lernende. Weisen Sie sie zuerst einer anderen Klasse zu.`,
      );
    }
    await this.classes.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'school_class',
      entityId: id,
      action: 'delete',
      before: snapshot(cls),
      summary: `hat Klasse «${cls.code}» gelöscht`,
    });
  }

  /** Replaces the school days of a class for one school year (other years untouched). */
  async replaceClassDays(
    id: string,
    dto: ReplaceSchoolClassDaysDto,
    actor: AuthUser,
  ): Promise<SchoolClassView> {
    const cls = await this.loadClass(id);
    const weekdays = [...new Set(dto.days.map((d) => d.weekday))].sort(
      (a, b) => a - b,
    );
    await this.ds.transaction(async (em) => {
      await em.delete(SchoolClassDay, {
        schoolClassId: id,
        schoolYearStart: dto.schoolYearStart,
      });
      if (weekdays.length) {
        await em.insert(
          SchoolClassDay,
          weekdays.map((weekday) => ({
            schoolClassId: id,
            schoolYearStart: dto.schoolYearStart,
            weekday,
          })),
        );
      }
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'school_class',
      entityId: id,
      action: 'replace_days',
      before: {
        schoolYearStart: dto.schoolYearStart,
        days: cls.days
          .filter((d) => d.schoolYearStart === dto.schoolYearStart)
          .map((d) => d.weekday),
      },
      after: {
        schoolYearStart: dto.schoolYearStart,
        days: weekdays,
      },
      summary: `hat die Schultage ${dto.schoolYearStart}/${String(dto.schoolYearStart + 1).slice(2)} von Klasse «${cls.code}» gesetzt`,
    });
    return this.getClass(id);
  }

  // --- Helpers ------------------------------------------------------------

  /** A class with its school, for the class page. */
  async getClassDetail(id: string): Promise<SchoolClassDetail> {
    const cls = await this.loadClass(id);
    const school = await this.load(cls.vocationalSchoolId);
    const counts = await this.apprenticeCounts(cls.vocationalSchoolId);
    return {
      ...toClassView(cls, counts),
      school: { id: school.id, name: school.name },
    };
  }

  private async getClass(id: string): Promise<SchoolClassView> {
    const cls = await this.loadClass(id);
    const counts = await this.apprenticeCounts(cls.vocationalSchoolId);
    return toClassView(cls, counts);
  }

  private async load(id: string): Promise<VocationalSchool> {
    const school = await this.schools.findOne({
      where: { id },
      relations: { nearestLocation: true },
    });
    if (!school) throw new NotFoundException('Berufsschule nicht gefunden.');
    return school;
  }

  private async loadClass(id: string): Promise<SchoolClass> {
    const cls = await this.classes.findOne({
      where: { id },
      relations: { days: true },
      order: { days: { schoolYearStart: 'ASC', weekday: 'ASC' } },
    });
    if (!cls) throw new NotFoundException('Klasse nicht gefunden.');
    return cls;
  }

  private async assertLocation(id: string): Promise<void> {
    if (!(await this.locations.existsBy({ id }))) {
      throw new BadRequestException('Unbekannter Standort.');
    }
  }

  /**
   * Learners per school and class (active and in total), and the Jahrgang of
   * each class: the one most of its learners belong to.
   */
  private async apprenticeCounts(schoolId?: string): Promise<Counts> {
    const qb = this.apprentices
      .createQueryBuilder('a')
      .innerJoin('a.cohort', 'c')
      .select('a.vocationalSchoolId', 'schoolId')
      .addSelect('a.schoolClassId', 'classId')
      .addSelect('c.id', 'cohortId')
      .addSelect('c.label', 'cohortLabel')
      .addSelect('COUNT(*)', 'total')
      .addSelect("COUNT(*) FILTER (WHERE a.status = 'active')", 'active')
      .groupBy('a.vocationalSchoolId')
      .addGroupBy('a.schoolClassId')
      .addGroupBy('c.id');
    if (schoolId) qb.andWhere('a.vocationalSchoolId = :schoolId', { schoolId });
    const rows = await qb.getRawMany<{
      schoolId: string;
      classId: string | null;
      cohortId: string;
      cohortLabel: string;
      total: string;
      active: string;
    }>();
    const counts: Counts = {
      schools: new Map(),
      classes: new Map(),
      cohortOfClass: new Map(),
    };
    const add = (
      map: Map<string, { active: number; total: number }>,
      key: string,
      active: number,
      total: number,
    ) => {
      const current = map.get(key) ?? { active: 0, total: 0 };
      map.set(key, {
        active: current.active + active,
        total: current.total + total,
      });
    };
    // Largest group first, so the first cohort seen per class is its Jahrgang.
    rows.sort((a, b) => Number(b.total) - Number(a.total));
    for (const r of rows) {
      const active = Number(r.active);
      const total = Number(r.total);
      add(counts.schools, r.schoolId, active, total);
      if (!r.classId) continue;
      add(counts.classes, r.classId, active, total);
      if (!counts.cohortOfClass.has(r.classId)) {
        counts.cohortOfClass.set(r.classId, {
          id: r.cohortId,
          label: r.cohortLabel,
        });
      }
    }
    return counts;
  }

  private toView(
    s: VocationalSchool,
    classes: SchoolClass[],
    counts: Counts,
  ): VocationalSchoolView {
    const learners = counts.schools.get(s.id);
    return {
      id: s.id,
      name: s.name,
      language: s.language,
      nearestLocation: {
        id: s.nearestLocation.id,
        code: s.nearestLocation.code,
        name: s.nearestLocation.name,
      },
      active: s.active,
      classes: classes.map((c) => toClassView(c, counts)),
      apprenticeCount: learners?.active ?? 0,
      apprenticeTotal: learners?.total ?? 0,
    };
  }
}

function toClassView(c: SchoolClass, counts: Counts): SchoolClassView {
  const learners = counts.classes.get(c.id);
  return {
    id: c.id,
    code: c.code,
    cohort: counts.cohortOfClass.get(c.id) ?? null,
    days: [...(c.days ?? [])]
      .sort(
        (a, b) =>
          a.schoolYearStart - b.schoolYearStart || a.weekday - b.weekday,
      )
      .map((d) => ({
        id: d.id,
        schoolYearStart: d.schoolYearStart,
        weekday: d.weekday,
      })),
    apprenticeCount: learners?.active ?? 0,
    apprenticeTotal: learners?.total ?? 0,
  };
}

function dtoColumns(dto: UpdateSchoolClassDto): Partial<SchoolClass> {
  const columns: Partial<SchoolClass> = {};
  if (dto.code !== undefined) columns.code = dto.code;
  return columns;
}
