import { apiFetch } from "./client";
import { withQuery } from "./query";
import type { ApiFetcher } from "./request";
import { fetchPage, type ListPageParams, type Page } from "./tabular";
import type { Review } from "./reviews";

/** `GET /qualifications`: sorted by name. */
export type Qualification = {
  /** Prüfung of the row; the badge opens the review dialog. */
  review: Review;
  id: string;
  name: string;
  /** Years it stays valid once obtained; `null`: does not expire. */
  validityYears: number | null;
};

export type CreateQualification = {
  name: string;
  validityYears?: number | null;
};

export type UpdateQualification = Partial<CreateQualification>;

export const QUALIFICATIONS_PATH = "/qualifications";

/** All qualifications, for the pickers. */
export function listQualifications(fetcher: ApiFetcher = apiFetch): Promise<Qualification[]> {
  return fetcher<Qualification[]>(QUALIFICATIONS_PATH);
}

/** Filters of `GET /qualifications`; `q` matches the name. */
export type QualificationFilters = ListPageParams & { q?: string };

/** Qualifications matching the filters with the total, for the Kataloge tab. */
export function listQualificationsPage(
  filters: QualificationFilters,
  fetcher: ApiFetcher = apiFetch,
): Promise<Page<Qualification>> {
  return fetchPage<Qualification>(withQuery(QUALIFICATIONS_PATH, filters), fetcher);
}

export function createQualification(dto: CreateQualification, fetcher: ApiFetcher = apiFetch): Promise<Qualification> {
  return fetcher<Qualification>(QUALIFICATIONS_PATH, { method: "POST", body: dto });
}

export function updateQualification(
  id: string,
  dto: UpdateQualification,
  fetcher: ApiFetcher = apiFetch,
): Promise<Qualification> {
  return fetcher<Qualification>(`${QUALIFICATIONS_PATH}/${encodeURIComponent(id)}`, { method: "PATCH", body: dto });
}

/** Hard delete; the backend answers 409 while an Ausbilder, Kurstyp or Gerätetyp still uses it. */
export function deleteQualification(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`${QUALIFICATIONS_PATH}/${encodeURIComponent(id)}`, { method: "DELETE" });
}
