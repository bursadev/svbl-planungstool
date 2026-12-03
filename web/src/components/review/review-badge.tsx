"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { DataTableHead } from "@/components/data";
import type { Review, ReviewableType, ReviewStatus } from "@/lib/api/reviews";
import { cn } from "@/lib/utils";
import { ReviewDialog } from "./review-dialog";

export const REVIEW_LABELS: Record<ReviewStatus, string> = {
  unreviewed: "Ungeprüft",
  ok: "Geprüft",
  flagged: "Markiert",
};

const TONE: Record<ReviewStatus, string> = {
  unreviewed: "text-muted-foreground",
  ok: "border-transparent bg-ok-soft text-ok",
  flagged: "border-transparent bg-warn-soft text-warn",
};

type ReviewBadgeProps = {
  type: ReviewableType;
  id: string;
  review: Review;
  /** How the row is named in the dialog title, e.g. «üK 1.1 EFZ Einführungstag». */
  label: string;
};

/**
 * The «Prüfung» cell of every Stammdaten list: Ungeprüft, Geprüft or Markiert (with the note as
 * tooltip). Clicking it opens the same review dialog everywhere.
 */
export function ReviewBadge({ type, id, review, label }: ReviewBadgeProps) {
  const [open, setOpen] = useState(false);
  // The dialog is portaled, but React still bubbles its clicks to the row: keep them from a LinkRow.
  return (
    <span className="contents" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={review.note ?? undefined}
        aria-label={`Prüfung von ${label}: ${REVIEW_LABELS[review.status]}`}
        className="rounded-4xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Badge variant="outline" className={cn("cursor-pointer", TONE[review.status])}>
          {REVIEW_LABELS[review.status]}
        </Badge>
      </button>
      <ReviewDialog open={open} onOpenChange={setOpen} type={type} id={id} label={label} />
    </span>
  );
}

/** Header of the «Prüfung» column. */
export function ReviewHead() {
  return <DataTableHead className="w-0 whitespace-nowrap">Prüfung</DataTableHead>;
}
