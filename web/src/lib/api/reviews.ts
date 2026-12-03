import { apiFetch } from "./client";
import type { ApiFetcher } from "./request";

/** Prüfstatus of a Stammdaten row: scraped and imported rows start `unreviewed`. */
export type ReviewStatus = "unreviewed" | "ok" | "flagged";

/** What every list row carries of its Prüfung. */
export type Review = { status: ReviewStatus; note: string | null };

/** The Stammdaten with a Prüfung, named as in the audit log. */
export type ReviewableType =
  | "course"
  | "instructor"
  | "apprentice"
  | "vocational_school"
  | "location"
  | "course_type"
  | "curriculum_module"
  | "qualification"
  | "device_type";

/** `GET /reviews/:type/:id`: the Prüfung with who changed it last. */
export type ReviewDetail = Review & {
  entityType: ReviewableType;
  entityId: string;
  label: string;
  changedAt: string | null;
  changedBy: { id: string; name: string } | null;
};

const path = (type: ReviewableType, id: string) => `/reviews/${type}/${encodeURIComponent(id)}`;

export function getReview(type: ReviewableType, id: string, fetcher: ApiFetcher = apiFetch): Promise<ReviewDetail> {
  return fetcher<ReviewDetail>(path(type, id));
}

/** A note is required for «flagged»; it is kept with the other states too. */
export function setReview(
  type: ReviewableType,
  id: string,
  dto: { status: ReviewStatus; note: string | null },
  fetcher: ApiFetcher = apiFetch,
): Promise<ReviewDetail> {
  return fetcher<ReviewDetail>(path(type, id), { method: "PUT", body: dto });
}
