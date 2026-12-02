import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { WRITE_ROLES } from '../auth/roles.decorator.js';
import {
  applyArchive,
  applySearch,
  pageOf,
  type Page,
} from '../common/list-query.js';
import type { Track } from '../database/enums.js';
import { Apprentice } from './apprentice.entity.js';
import { AuditService } from '../system/audit.service.js';
import type {
  ListApprenticesQuery,
  UpdateApprenticeDto,
} from './dto/apprentice.dto.js';
import { SchoolClass } from './school-class.entity.js';
import { VocationalSchool } from './vocational-school.entity.js';

export interface ApprenticeRow {
  id: string;
  firstName: string;
  lastName: string;
  /** The track of the cohort. */
  track: Track;
  status: Apprentice['status'];
  cohort: { id: string; label: string };
  vocationalSchool: { id: string; shortName: string; name: string };
  schoolClass: { id: string; code: string } | null;
}

export interface ApprenticeDetail extends ApprenticeRow {
  /** Only for planners and admins; null for other roles. */
  ahvNumber: string | null;
  email: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** One changed field of a history entry, with the values as the UI shows them. */
export interface ApprenticeChange {
  label: string;
  before: string | null;
  after: string | null;
}

export interface ApprenticeHistoryEntry {
  id: string;
  occurredAt: Date;
  actor: string | null;
  summary: string;
  changes: ApprenticeChange[];
}

/** The fields a planner may correct, as they are written to the audit entry and listed in the history. */
const AUDITED_FIELDS = [
  ['ahvNumber', 'AHV-Nummer'],
  ['email', 'E-Mail'],
  ['vocationalSchool', 'Berufsschule'],
  ['schoolClass', 'Klasse'],
] as const;

/**
 * The school export is the source of truth (Requirements §7): no create and
 * no delete here. Planners may correct the AHV number, the e-mail, the school
 * and the class; every correction is audited.
 */
@Injectable()
export class ApprenticesService {
  constructor(
    @InjectRepository(Apprentice)
    private readonly apprentices: Repository<Apprentice>,
    @InjectRepository(VocationalSchool)
    private readonly schools: Repository<VocationalSchool>,
    @InjectRepository(SchoolClass)
    private readonly classes: Repository<SchoolClass>,
    private readonly audit: AuditService,
  ) {}

  /**
   * Lernende as list rows, filtered and (with `page`) paged; the total goes
   * into `X-Total-Count`. See `query` for the filters.
   */
  async list(query: ListApprenticesQuery = {}): Promise<Page<ApprenticeRow>> {
    const page = await this.query(query);
    return { total: page.total, items: page.items.map(toRow) };
  }

  /**
   * The matching Lernende with their relations, unpaged unless `page` is set:
   * the rows of the CSV export. `q` matches first and last name, e-mail and
   * class, word by word and ignoring accents. Active = status `active`; archived = finished or dropped.
   */
  async query(query: ListApprenticesQuery = {}): Promise<Page<Apprentice>> {
    const qb = this.apprentices
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.cohort', 'cohort')
      .leftJoinAndSelect('a.vocationalSchool', 'school')
      .leftJoinAndSelect('a.schoolClass', 'cls')
      // Last name, then first name, as one sort key for `pageOf`.
      .addSelect("concat(a.lastName, ' ', a.firstName)", 'name_sort');
    applySearch(
      qb,
      ['a.firstName', 'a.lastName', 'a.email', 'cls.code'],
      query.q,
    );
    applyArchive(qb, query.archive, "a.status = 'active'");
    if (query.vocationalSchoolId) {
      qb.andWhere('a.vocationalSchoolId = :schoolId', {
        schoolId: query.vocationalSchoolId,
      });
    }
    if (query.cohortId)
      qb.andWhere('a.cohortId = :cohortId', { cohortId: query.cohortId });
    if (query.schoolClassId) {
      qb.andWhere('a.schoolClassId = :classId', {
        classId: query.schoolClassId,
      });
    }
    if (query.startYear) {
      qb.andWhere('cohort.startYear = :startYear', {
        startYear: query.startYear,
      });
    }
    if (query.track) {
      qb.andWhere('cohort.track = :track', { track: query.track });
    }
    return pageOf(
      qb,
      query,
      {
        name: 'name_sort',
        school: 'school.shortName',
        cohort: 'cohort.label',
      },
      'name',
      'a.id',
    );
  }

  async get(id: string, actor: AuthUser): Promise<ApprenticeDetail> {
    const a = await this.load(id);
    return {
      ...toRow(a),
      ahvNumber: WRITE_ROLES.includes(actor.role) ? a.ahvNumber : null,
      email: a.email,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  }

  /**
   * Corrects the AHV number, e-mail, school and class. The class must belong
   * to the (new) school; changing the school without naming a class clears it.
   */
  async update(
    id: string,
    dto: UpdateApprenticeDto,
    actor: AuthUser,
  ): Promise<ApprenticeDetail> {
    const a = await this.load(id);
    const before = auditView(a);

    if (dto.ahvNumber !== undefined) a.ahvNumber = dto.ahvNumber;
    if (dto.email !== undefined) a.email = dto.email;
    if (
      dto.vocationalSchoolId !== undefined &&
      dto.vocationalSchoolId !== a.vocationalSchoolId
    ) {
      const school = await this.schools.findOneBy({
        id: dto.vocationalSchoolId,
      });
      if (!school) throw new BadRequestException('Unbekannte Berufsschule.');
      a.vocationalSchoolId = school.id;
      a.vocationalSchool = school;
      a.schoolClassId = null;
      a.schoolClass = null;
    }
    if (dto.schoolClassId !== undefined) {
      const cls = dto.schoolClassId
        ? await this.classes.findOneBy({ id: dto.schoolClassId })
        : null;
      if (dto.schoolClassId && !cls) {
        throw new BadRequestException('Unbekannte Klasse.');
      }
      if (cls && cls.vocationalSchoolId !== a.vocationalSchoolId) {
        throw new BadRequestException(
          'Die Klasse gehört nicht zu dieser Berufsschule.',
        );
      }
      a.schoolClassId = cls?.id ?? null;
      a.schoolClass = cls;
    }

    const after = auditView(a);
    if (AUDITED_FIELDS.every(([key]) => before[key] === after[key])) {
      return this.get(id, actor);
    }
    await this.apprentices.save(a);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'apprentice',
      entityId: id,
      action: 'update',
      before,
      after,
      summary: `hat Lernende/n «${a.firstName} ${a.lastName}» geändert`,
    });
    return this.get(id, actor);
  }

  /** The audited corrections of one Lernende/r, newest first, as field-level changes. */
  async history(id: string): Promise<ApprenticeHistoryEntry[]> {
    if (!(await this.apprentices.existsBy({ id }))) {
      throw new NotFoundException('Lernende/r nicht gefunden.');
    }
    const entries = await this.audit.history('apprentice', id);
    return entries.map((e) => ({
      id: e.id,
      occurredAt: e.occurredAt,
      actor: e.actor,
      summary: e.summary,
      changes: AUDITED_FIELDS.map(([key, label]) => ({
        label,
        before: text(e.before?.[key]),
        after: text(e.after?.[key]),
      })).filter((c) => c.before !== c.after),
    }));
  }

  private async load(id: string): Promise<Apprentice> {
    const a = await this.apprentices.findOne({
      where: { id },
      relations: { cohort: true, vocationalSchool: true, schoolClass: true },
    });
    if (!a) throw new NotFoundException('Lernende/r nicht gefunden.');
    return a;
  }
}

/** The audited fields with school and class as the names a reader recognises. */
function auditView(a: Apprentice): Record<string, string | null> {
  return {
    ahvNumber: a.ahvNumber,
    email: a.email,
    vocationalSchool: a.vocationalSchool.shortName,
    schoolClass: a.schoolClass?.code ?? null,
  };
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function toRow(a: Apprentice): ApprenticeRow {
  return {
    id: a.id,
    firstName: a.firstName,
    lastName: a.lastName,
    track: a.cohort.track,
    status: a.status,
    cohort: { id: a.cohort.id, label: a.cohort.label },
    vocationalSchool: {
      id: a.vocationalSchool.id,
      shortName: a.vocationalSchool.shortName,
      name: a.vocationalSchool.name,
    },
    schoolClass: a.schoolClass
      ? { id: a.schoolClass.id, code: a.schoolClass.code }
      : null,
  };
}
