import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type FindOptionsWhere } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { ReviewStatus } from '../database/enums.js';
import type { ReviewState } from '../database/review-state.js';
import { AuditService } from '../system/audit.service.js';
import { User } from '../users/user.entity.js';
import type { SetReviewDto } from './dto/review.dto.js';
import { REVIEWABLES, type ReviewableType } from './reviewables.js';

/** The Prüfung as the review dialog shows it. */
export interface ReviewDetail {
  entityType: ReviewableType;
  entityId: string;
  label: string;
  status: ReviewStatus;
  note: string | null;
  changedAt: Date | null;
  changedBy: { id: string; name: string } | null;
}

const STATUS_TEXT: Record<ReviewStatus, string> = {
  [ReviewStatus.Unreviewed]: 'auf ungeprüft gesetzt',
  [ReviewStatus.Ok]: 'als geprüft markiert',
  [ReviewStatus.Flagged]: 'zur Prüfung markiert',
};

type Row = { id: string; review: ReviewState };

/** Reads and sets the Prüfung of any reviewable Stammdaten row; one dialog serves them all. */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  async get(type: ReviewableType, id: string): Promise<ReviewDetail> {
    const { row, label } = await this.load(type, id);
    const user = row.review.changedByUserId
      ? await this.ds
          .getRepository(User)
          .findOneBy({ id: row.review.changedByUserId })
      : null;
    return {
      entityType: type,
      entityId: id,
      label,
      status: row.review.status,
      note: row.review.note,
      changedAt: row.review.changedAt,
      changedBy: user ? { id: user.id, name: user.displayName } : null,
    };
  }

  async set(
    type: ReviewableType,
    id: string,
    dto: SetReviewDto,
    actor: AuthUser,
  ): Promise<ReviewDetail> {
    const note = dto.note?.trim() || null;
    if (dto.status === ReviewStatus.Flagged && !note) {
      throw new BadRequestException(
        'Bitte beim Markieren notieren, was zu prüfen ist.',
      );
    }
    const { row, label } = await this.load(type, id);
    const before = { status: row.review.status, note: row.review.note };
    const r = REVIEWABLES[type];
    await this.ds.getRepository<Row>(r.entity as never).update(id, {
      review: {
        status: dto.status,
        note,
        changedAt: new Date(),
        changedByUserId: actor.dbUserId,
      },
    } as never);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: type,
      entityId: id,
      action: 'review',
      before,
      after: { status: dto.status, note },
      summary: `hat ${r.noun} «${label}» ${STATUS_TEXT[dto.status]}`,
    });
    return this.get(type, id);
  }

  private async load(
    type: ReviewableType,
    id: string,
  ): Promise<{ row: Row; label: string }> {
    const r = REVIEWABLES[type];
    const row = (await this.ds.getRepository<Row>(r.entity as never).findOne({
      where: { id } as FindOptionsWhere<Row>,
      relations: r.relations as never,
    })) as Row | null;
    if (!row) throw new NotFoundException('Eintrag nicht gefunden.');
    return { row, label: (r.label as (row: Row) => string)(row) };
  }
}
