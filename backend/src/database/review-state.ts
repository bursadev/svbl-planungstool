import { Column } from 'typeorm';
import { REVIEW_STATUS_ENUM, ReviewStatus } from './enums.js';

/**
 * Prüfung of a Stammdaten row, embedded as `review_status`, `review_note`, `review_changed_at`,
 * `review_changed_by_user_id`: whether someone checked the (often scraped) data, or flagged it with
 * a note. It can move back and forth; every change is in the audit log. Set only through
 * `ReviewsService`, never by the row's own create/update.
 */
export class ReviewState {
  @Column({
    type: 'enum',
    enum: ReviewStatus,
    enumName: REVIEW_STATUS_ENUM,
    default: ReviewStatus.Unreviewed,
  })
  status: ReviewStatus;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  changedAt: Date | null;

  /** Null for a system source (import, planning run) or before any change. */
  @Column({ type: 'uuid', nullable: true })
  changedByUserId: string | null;
}

/** What lists show of the Prüfung: status and note. */
export type ReviewView = Pick<ReviewState, 'status' | 'note'>;

export function reviewView(review: ReviewState): ReviewView {
  return { status: review.status, note: review.note };
}
