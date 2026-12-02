import { Injectable, NotFoundException } from '@nestjs/common';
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
import type { ListApprenticesQuery } from './dto/apprentice.dto.js';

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

/** Read-only: the school export is the source of truth (Requirements §7). */
@Injectable()
export class ApprenticesService {
  constructor(
    @InjectRepository(Apprentice)
    private readonly apprentices: Repository<Apprentice>,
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
    const a = await this.apprentices.findOne({
      where: { id },
      relations: {
        cohort: true,
        vocationalSchool: true,
        schoolClass: true,
      },
    });
    if (!a) throw new NotFoundException('Lernende/r nicht gefunden.');
    return {
      ...toRow(a),
      ahvNumber: WRITE_ROLES.includes(actor.role) ? a.ahvNumber : null,
      email: a.email,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  }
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
