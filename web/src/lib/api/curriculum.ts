import { apiFetch } from "./client";
import { withQuery } from "./query";
import type { ApiFetcher } from "./request";
import type { Track } from "../format";
import type { Review } from "./reviews";

export type CourseTypeRef = { id: string; code: string; name: string; durationDays: number };

/** `GET /curriculum-modules`: one ÜK-Modul of a Lehrgang, ordered by track, semester, sequence. */
export type CurriculumModule = {
  /** Prüfung of the row; the badge opens the review dialog. */
  review: Review;
  id: string;
  track: Track;
  /** 1–6 */
  semester: number;
  sequence: number;
  courseType: CourseTypeRef;
  /** Modules of the same track that must be attended first; `code` is the course type's code. */
  prerequisites: { id: string; code: string; name: string }[];
};

export type CreateCurriculumModule = {
  track: Track;
  courseTypeId: string;
  semester: number;
  sequence: number;
  prerequisiteModuleIds?: string[];
};

/** `prerequisiteModuleIds` replaces the whole set when present. */
export type UpdateCurriculumModule = Partial<CreateCurriculumModule>;

/** `GET /cohorts`: Jahrgänge, newest first; created with the Lernende (Lehrgang + Lehrbeginn). */
export type Cohort = {
  id: string;
  track: Track;
  startYear: number;
  /** Always «first school year Lehrgang», e.g. «2026/27 EFZ»; set by the backend. */
  label: string;
  createdAt: string;
  updatedAt: string;
};

// --- Modules --------------------------------------------------------------------------------

export function listCurriculumModules(track?: Track, fetcher: ApiFetcher = apiFetch): Promise<CurriculumModule[]> {
  return fetcher<CurriculumModule[]>(withQuery("/curriculum-modules", { track }));
}

export function createCurriculumModule(
  dto: CreateCurriculumModule,
  fetcher: ApiFetcher = apiFetch,
): Promise<CurriculumModule> {
  return fetcher<CurriculumModule>("/curriculum-modules", { method: "POST", body: dto });
}

export function updateCurriculumModule(
  id: string,
  dto: UpdateCurriculumModule,
  fetcher: ApiFetcher = apiFetch,
): Promise<CurriculumModule> {
  return fetcher<CurriculumModule>(`/curriculum-modules/${encodeURIComponent(id)}`, { method: "PATCH", body: dto });
}

export function deleteCurriculumModule(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`/curriculum-modules/${encodeURIComponent(id)}`, { method: "DELETE" });
}

// --- Cohorts --------------------------------------------------------------------------------

export function listCohorts(fetcher: ApiFetcher = apiFetch): Promise<Cohort[]> {
  return fetcher<Cohort[]>("/cohorts");
}
