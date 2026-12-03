import { apiFetch } from "./client";
import { withQuery } from "./query";
import type { ApiFetcher } from "./request";
import { fetchPage, type ListPageParams, type Page } from "./tabular";
import type { Track } from "../format";
import type { Review } from "./reviews";

export type ApprenticeStatus = "active" | "finished" | "dropped";

/** One row of `GET /apprentices`. */
export type ApprenticeRow = {
  /** Prüfung of the row; the badge opens the review dialog. */
  review: Review;
  id: string;
  firstName: string;
  lastName: string;
  /** The track of the Jahrgang. */
  track: Track;
  status: ApprenticeStatus;
  cohort: { id: string; label: string };
  vocationalSchool: { id: string; name: string };
  schoolClass: { id: string; code: string } | null;
};

/** `GET /apprentices/:id`: the row plus the Stammdaten. */
export type Apprentice = ApprenticeRow & {
  /** Only planners and admins see it; `null` for every other role and while no source delivers it. */
  ahvNumber: string | null;
  email: string | null;
  /** `YYYY-MM-DD`; only planners and admins see it. */
  birthDate: string | null;
};

/** `POST /apprentices`: a Lernende/r entered by hand; the class must belong to the school. */
export type CreateApprentice = {
  firstName: string;
  lastName: string;
  /** Lehrgang and Lehrbeginn; the Jahrgang is created if new. */
  track: Track;
  startYear: number;
  vocationalSchoolId: string;
  schoolClassId?: string | null;
  ahvNumber?: string | null;
  email?: string | null;
  birthDate?: string | null;
};

/** `PATCH /apprentices/:id`: the fields a planner may correct; `null` clears a value. */
export type UpdateApprentice = {
  ahvNumber?: string | null;
  email?: string | null;
  birthDate?: string | null;
  vocationalSchoolId?: string;
  /** Must belong to the school; a new school without a class clears the class. */
  schoolClassId?: string | null;
};

/** One corrected field of a history entry, with the values as shown to the user. */
export type ApprenticeChange = {
  label: string;
  before: string | null;
  after: string | null;
};

/** One entry of `GET /apprentices/:id/history`, newest first. */
export type ApprenticeHistoryEntry = {
  id: string;
  /** Entered by hand, created by an import, or a later correction. */
  kind: "created" | "imported" | "updated";
  /** ISO timestamp. */
  occurredAt: string;
  /** Display name of the user; `null` for system jobs and deleted users. */
  actor: string | null;
  summary: string;
  changes: ApprenticeChange[];
};

/**
 * Filters of `GET /apprentices`. The archive scope maps onto the status: active
 * = `active`, archived = finished or dropped.
 */
export type ApprenticeFilters = ListPageParams & {
  /** Matches first and last name, e-mail and class, ignoring accents. */
  q?: string;
  vocationalSchoolId?: string;
  /** A class of that school. */
  schoolClassId?: string;
  /** One Jahrgang: start year and Lehrgang together («2025 EFZ»). */
  cohortId?: string;
};

export const APPRENTICES_PATH = "/apprentices";

/** The filters as API query parameters (also for «Gefilterte Ansicht exportieren»). */
export function apprenticeQuery(filters: ApprenticeFilters = {}): Record<string, string | number | undefined> {
  return { ...filters };
}

/**
 * Lernende sorted by last name, then first name; all of them unless `page` is set. Defaults to the
 * browser client; Server Components pass `serverApiFetch` from `@/lib/api/server`.
 */
export function listApprentices(
  filters: ApprenticeFilters = {},
  fetcher: ApiFetcher = apiFetch,
): Promise<ApprenticeRow[]> {
  return fetcher<ApprenticeRow[]>(withQuery(APPRENTICES_PATH, apprenticeQuery(filters)));
}

/** One page of Lernende with the total number of matches. */
export function listApprenticesPage(
  filters: ApprenticeFilters,
  fetcher: ApiFetcher = apiFetch,
): Promise<Page<ApprenticeRow>> {
  return fetchPage<ApprenticeRow>(withQuery(APPRENTICES_PATH, apprenticeQuery(filters)), fetcher);
}

/** One Lernende/r with all Stammdaten; throws `ApiError` 404 when the id does not exist. */
export function getApprentice(id: string, fetcher: ApiFetcher = apiFetch): Promise<Apprentice> {
  return fetcher<Apprentice>(`/apprentices/${encodeURIComponent(id)}`);
}

/** Planner and admin only: enters a Lernende/r by hand; the creation starts its history. */
export function createApprentice(dto: CreateApprentice, fetcher: ApiFetcher = apiFetch): Promise<Apprentice> {
  return fetcher<Apprentice>(APPRENTICES_PATH, { method: "POST", body: dto });
}

/** Planner and admin only: corrects AHV number, e-mail, school and class; the change is audited. */
export function updateApprentice(
  id: string,
  dto: UpdateApprentice,
  fetcher: ApiFetcher = apiFetch,
): Promise<Apprentice> {
  return fetcher<Apprentice>(`/apprentices/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: dto,
  });
}

/** Planner and admin only: the audited corrections of one Lernende/r, newest first. */
export function getApprenticeHistory(id: string, fetcher: ApiFetcher = apiFetch): Promise<ApprenticeHistoryEntry[]> {
  return fetcher<ApprenticeHistoryEntry[]>(`/apprentices/${encodeURIComponent(id)}/history`);
}
