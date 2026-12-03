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
import { formatDate } from '../common/tabular.js';
import { Apprentice } from './apprentice.entity.js';
import { AuditService } from '../system/audit.service.js';
import { Cohort } from '../curriculum/cohort.entity.js';
import { ensureCohort } from '../curriculum/cohorts.js';
import type {
  CreateApprenticeDto,
  ListApprenticesQuery,
  UpdateApprenticeDto,
} from './dto/apprentice.dto.js';
import { SchoolClass } from './school-class.entity.js';
import { VocationalSchool } from './vocational-school.entity.js';
import { reviewView, type ReviewView } from '../database/review-state.js';

export interface ApprenticeRow {
  review: ReviewView;
  id: string;
  firstName: string;
  lastName: string;
  /** The track of the cohort. */
  track: Track;
  status: Apprentice['status'];
  cohort: { id: string; label: string };
  vocationalSchool: { id: string; name: string };
  schoolClass: { id: string; code: string } | null;
}

export interface ApprenticeDetail extends ApprenticeRow {
  /** Only for planners and admins; null for other roles. */
  ahvNumber: string | null;
  /** `YYYY-MM-DD`; only for planners and admins, null for other roles. */
  birthDate: string | null;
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

/**
 * How an entry came about: entered by hand, created by an import (actor null),
 * or a later correction.
 */
export type ApprenticeHistoryKind = 'created' | 'imported' | 'updated';

export interface ApprenticeHistoryEntry {
  id: string;
  kind: ApprenticeHistoryKind;
  occurredAt: Date;
  actor: string | null;
  summary: string;
  changes: ApprenticeChange[];
}

/**
 * The fields written to every audit entry of a Lernende/r and listed in the
 * history: a creation lists the values it started with, a correction the
 * fields that changed.
 */
const AUDITED_FIELDS = [
  ['name', 'Name'],
  ['birthDate', 'Geburtsdatum'],
  ['cohort', 'Jahrgang'],
  ['ahvNumber', 'AHV-Nummer'],
  ['email', 'E-Mail'],
  ['vocationalSchool', 'Berufsschule'],
  ['schoolClass', 'Klasse'],
] as const;

/**
 * Most Lernende come from the school export (audit action `import`); planners
 * can also enter one by hand (`create`) and correct the AHV number, the
 * e-mail, the school and the class (`update`). No delete: a Lernende/r leaves
 * through the status.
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
    @InjectRepository(Cohort)
    private readonly cohorts: Repository<Cohort>,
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
   * The matching Lernende with their relations, unpaged unless `page` is set.
   * `q` matches first and last name, e-mail and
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
    if (query.track) {
      qb.andWhere('cohort.track = :track', { track: query.track });
    }
    return pageOf(
      qb,
      query,
      {
        name: 'name_sort',
        school: 'school.name',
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
      birthDate: WRITE_ROLES.includes(actor.role) ? a.birthDate : null,
      email: a.email,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  }

  /** Enters a Lernende/r by hand; the audit entry `create` is the first of its history. */
  async create(
    dto: CreateApprenticeDto,
    actor: AuthUser,
  ): Promise<ApprenticeDetail> {
    const school = await this.schools.findOneBy({ id: dto.vocationalSchoolId });
    if (!school) throw new BadRequestException('Unbekannte Berufsschule.');
    const cls = dto.schoolClassId
      ? await this.classes.findOneBy({ id: dto.schoolClassId })
      : null;
    if (dto.schoolClassId && !cls) {
      throw new BadRequestException('Unbekannte Klasse.');
    }
    if (cls && cls.vocationalSchoolId !== school.id) {
      throw new BadRequestException(
        'Die Klasse gehört nicht zu dieser Berufsschule.',
      );
    }

    const cohort = await ensureCohort(
      this.cohorts.manager,
      dto.track,
      dto.startYear,
    );
    const a = await this.apprentices.save(
      this.apprentices.create({
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        ahvNumber: dto.ahvNumber ?? null,
        email: dto.email ?? null,
        birthDate: dto.birthDate ?? null,
        cohortId: cohort.id,
        vocationalSchoolId: school.id,
        schoolClassId: cls?.id ?? null,
      }),
    );
    Object.assign(a, { cohort, vocationalSchool: school, schoolClass: cls });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'apprentice',
      entityId: a.id,
      action: 'create',
      after: auditView(a),
      summary: `hat Lernende/n «${a.firstName} ${a.lastName}» angelegt`,
    });
    return this.get(a.id, actor);
  }

  /**
   * Corrects the AHV number, e-mail, birth date, school and class. The class must belong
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
    if (dto.birthDate !== undefined) a.birthDate = dto.birthDate;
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
    return entries.map((e) => {
      const kind = historyKind(e.action);
      const changes = AUDITED_FIELDS.map(([key, label]) => ({
        label,
        before: text(e.before?.[key]),
        after: text(e.after?.[key]),
      }));
      return {
        id: e.id,
        kind,
        occurredAt: e.occurredAt,
        actor: e.actor,
        summary: e.summary,
        // A creation lists what it started with, a correction what it changed.
        changes: changes.filter((c) =>
          kind === 'updated' ? c.before !== c.after : c.after !== null,
        ),
      };
    });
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

function historyKind(action: string): ApprenticeHistoryKind {
  if (action === 'create') return 'created';
  if (action === 'import') return 'imported';
  return 'updated';
}

/**
 * The audited fields with Jahrgang, school and class as the names a reader
 * recognises. The migration `ApprenticeImportHistory` writes the same shape in
 * SQL for learners imported before the history existed.
 */
/** What `auditView` reads of a Lernende/r; the import builds it from a row before saving. */
export type AuditSource = Pick<
  Apprentice,
  'firstName' | 'lastName' | 'birthDate' | 'ahvNumber' | 'email'
> & {
  cohort: { label: string };
  vocationalSchool: { name: string };
  schoolClass: { code: string } | null;
};

export function auditView(a: AuditSource): Record<string, string | null> {
  return {
    name: `${a.firstName} ${a.lastName}`,
    birthDate: a.birthDate ? formatDate(a.birthDate) : null,
    cohort: a.cohort.label,
    ahvNumber: a.ahvNumber,
    email: a.email,
    vocationalSchool: a.vocationalSchool.name,
    schoolClass: a.schoolClass?.code ?? null,
  };
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function toRow(a: Apprentice): ApprenticeRow {
  return {
    id: a.id,
    review: reviewView(a.review),
    firstName: a.firstName,
    lastName: a.lastName,
    track: a.cohort.track,
    status: a.status,
    cohort: { id: a.cohort.id, label: a.cohort.label },
    vocationalSchool: {
      id: a.vocationalSchool.id,
      name: a.vocationalSchool.name,
    },
    schoolClass: a.schoolClass
      ? { id: a.schoolClass.id, code: a.schoolClass.code }
      : null,
  };
}
