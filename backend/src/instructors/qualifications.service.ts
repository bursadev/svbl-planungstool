import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import {
  applyArchive,
  applySearch,
  pageOf,
  type Page,
} from '../common/list-query.js';
import { AuditService, snapshot } from '../system/audit.service.js';
import type {
  CreateQualificationDto,
  ListQualificationsQuery,
  UpdateQualificationDto,
} from './dto/qualification.dto.js';
import { Qualification } from './qualification.entity.js';

@Injectable()
export class QualificationsService {
  constructor(
    @InjectRepository(Qualification)
    private readonly qualifications: Repository<Qualification>,
    private readonly audit: AuditService,
  ) {}

  /** Sorted by name, filtered and (with `page`) paged; `q` matches the name. */
  list(query: ListQualificationsQuery = {}): Promise<Page<Qualification>> {
    const qb = this.qualifications.createQueryBuilder('q');
    applySearch(qb, ['q.name'], query.q);
    applyArchive(qb, query.archive, 'q.active');
    return pageOf(
      qb,
      query,
      { name: 'q.name', validityYears: 'q.validityYears' },
      'name',
      'q.id',
    );
  }

  async get(id: string): Promise<Qualification> {
    const qualification = await this.qualifications.findOneBy({ id });
    if (!qualification) {
      throw new NotFoundException('Qualifikation nicht gefunden.');
    }
    return qualification;
  }

  async create(
    dto: CreateQualificationDto,
    actor: AuthUser,
  ): Promise<Qualification> {
    const qualification = await this.qualifications.save(
      this.qualifications.create(dto),
    );
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'qualification',
      entityId: qualification.id,
      action: 'create',
      after: snapshot(qualification),
      summary: `hat Qualifikation «${qualification.name}» angelegt`,
    });
    return qualification;
  }

  async update(
    id: string,
    dto: UpdateQualificationDto,
    actor: AuthUser,
  ): Promise<Qualification> {
    const qualification = await this.get(id);
    const before = snapshot(qualification);
    this.qualifications.merge(qualification, dto);
    await this.qualifications.save(qualification);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'qualification',
      entityId: id,
      action: 'update',
      before,
      after: snapshot(qualification),
      summary: `hat Qualifikation «${qualification.name}» geändert`,
    });
    return qualification;
  }

  /** Refused with 409 while an Ausbilder, course type or device type uses it. */
  async remove(id: string, actor: AuthUser): Promise<void> {
    const qualification = await this.get(id);
    await this.qualifications.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'qualification',
      entityId: id,
      action: 'delete',
      before: snapshot(qualification),
      summary: `hat Qualifikation «${qualification.name}» gelöscht`,
    });
  }
}
