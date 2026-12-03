import { apiFetch } from "./client";
import { withQuery } from "./query";
import type { ApiFetcher } from "./request";
import { fetchPage, type ListPageParams, type Page } from "./tabular";
import type { Language } from "../format";
import type { Review } from "./reviews";

export type EmploymentType = "employee" | "freelancer";
export type InstructorStatus = "active" | "inactive";
export type QualificationStatus = "valid" | "expiring" | "expired";
export type AvailabilityKind = "vacation" | "training" | "sick" | "other";
export type AvailabilityStatus = "requested" | "approved" | "rejected";

export type InstructorLocationRef = { id: string; code: string; name: string };
export type InstructorQualificationRef = { id: string; name: string };

/** One row of `GET /instructors`, sorted by last and first name unless `sort` says otherwise. */
export type InstructorRow = {
  /** Prüfung of the row; the badge opens the review dialog. */
  review: Review;
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  employmentType: EmploymentType;
  languages: Language[];
  status: InstructorStatus;
  /** The 1st Einsatzstandort. */
  homeLocation: InstructorLocationRef;
  /** Einsatzstandorte in order of preference; the first is `homeLocation`. */
  locations: InstructorLocationRef[];
  qualifications: InstructorQualificationRef[];
};

/** A qualification an Ausbilder holds, with its status for today («läuft ab»: under 60 days left). */
export type InstructorQualification = {
  /** The qualification's id. */
  id: string;
  name: string;
  validityYears: number | null;
  /** Last valid day; `null`: does not expire. */
  validUntil: string | null;
  status: QualificationStatus;
  /** Days until `validUntil` (negative when expired); `null` when it does not expire. */
  daysLeft: number | null;
};

export type Availability = {
  id: string;
  instructorId: string;
  startsOn: string;
  endsOn: string;
  kind: AvailabilityKind;
  status: AvailabilityStatus;
  requestedByUserId: string | null;
  decidedByUserId: string | null;
  decidedAt: string | null;
  note: string | null;
};

/** `GET /instructors/:id`: the row plus qualifications (by name) and availabilities (newest first). */
export type Instructor = Omit<InstructorRow, "qualifications"> & {
  qualifications: InstructorQualification[];
  availabilities: Availability[];
};

/**
 * Filters of `GET /instructors`. Archived Ausbilder are the inactive ones, so
 * the screen uses `archive`; `status` stays for other callers.
 */
export type InstructorFilters = ListPageParams & {
  /** Words matched against name, e-mail, phone and home location. */
  q?: string;
  language?: Language;
  /** Instructors whose home location this is. */
  locationId?: string;
  employmentType?: EmploymentType;
  status?: InstructorStatus;
  /** Holds this qualification. */
  qualificationId?: string;
  /** Holds a qualification in this status today (with `qualificationId`: that one). */
  qualificationStatus?: QualificationStatus;
};

export const INSTRUCTORS_PATH = "/instructors";

/** The filters as API query parameters. */
export function instructorQuery(filters: InstructorFilters = {}): Record<string, string | number | undefined> {
  return { ...filters };
}

export type CreateInstructor = {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  employmentType: EmploymentType;
  /** Einsatzstandorte in order of preference, at least one; the first is the Heimstandort. */
  locationIds: string[];
  /** At least one. */
  languages: Language[];
  status?: InstructorStatus;
};

export type UpdateInstructor = Partial<CreateInstructor>;

export type CreateAvailability = {
  startsOn: string;
  endsOn: string;
  kind: AvailabilityKind;
  /** Planners may set it; omitted: `vacation` → `requested`, everything else → `approved`. */
  status?: AvailabilityStatus;
  note?: string | null;
};

export type UpdateAvailability = Partial<CreateAvailability>;

const instructorPath = (id: string) => `/instructors/${encodeURIComponent(id)}`;

/**
 * Ausbilder sorted by name, all of them unless `page` is set. Defaults to the browser client;
 * Server Components pass `serverApiFetch` from `@/lib/api/server`.
 */
export function listInstructors(
  filters: InstructorFilters = {},
  fetcher: ApiFetcher = apiFetch,
): Promise<InstructorRow[]> {
  return fetcher<InstructorRow[]>(withQuery(INSTRUCTORS_PATH, instructorQuery(filters)));
}

/** One page of Ausbilder with the total number of matches. */
export function listInstructorsPage(
  filters: InstructorFilters,
  fetcher: ApiFetcher = apiFetch,
): Promise<Page<InstructorRow>> {
  return fetchPage<InstructorRow>(withQuery(INSTRUCTORS_PATH, instructorQuery(filters)), fetcher);
}

/** One Ausbilder with qualifications and availabilities; throws `ApiError` 404 when unknown. */
export function getInstructor(id: string, fetcher: ApiFetcher = apiFetch): Promise<Instructor> {
  return fetcher<Instructor>(instructorPath(id));
}

export function createInstructor(dto: CreateInstructor, fetcher: ApiFetcher = apiFetch): Promise<Instructor> {
  return fetcher<Instructor>("/instructors", { method: "POST", body: dto });
}

export function updateInstructor(
  id: string,
  dto: UpdateInstructor,
  fetcher: ApiFetcher = apiFetch,
): Promise<Instructor> {
  return fetcher<Instructor>(instructorPath(id), { method: "PATCH", body: dto });
}

/** Hard delete including qualifications and availabilities; 409 while assignments reference the Ausbilder. */
export function deleteInstructor(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(instructorPath(id), { method: "DELETE" });
}

export type InstructorChange = { label: string; before: string | null; after: string | null };

/** One entry of `GET /instructors/:id/history`, newest first. */
export type InstructorHistoryEntry = {
  id: string;
  /** The Ausbilder itself, a qualification, an absence or an assignment to a course. */
  kind: "instructor" | "qualification" | "absence" | "assignment";
  /** `create`, `update`, `delete`, `approve`, `reject`, `confirm`, `set_qualification`, … */
  action: string;
  occurredAt: string;
  actor: string | null;
  summary: string;
  /** Field by field, only for `kind: "instructor"`. */
  changes: InstructorChange[];
};

/** The Verlauf of an Ausbilder; planners and admins only. */
export function getInstructorHistory(id: string, fetcher: ApiFetcher = apiFetch): Promise<InstructorHistoryEntry[]> {
  return fetcher<InstructorHistoryEntry[]>(`${instructorPath(id)}/history`);
}

/**
 * Gives the Ausbilder a qualification or changes its «gültig bis». Omitted `validUntil` on a new
 * one: today plus the qualification's validity years; `null`: does not expire.
 */
export function setInstructorQualification(
  instructorId: string,
  qualificationId: string,
  validUntil: string | null | undefined,
  fetcher: ApiFetcher = apiFetch,
): Promise<Instructor> {
  return fetcher<Instructor>(`${instructorPath(instructorId)}/qualifications/${encodeURIComponent(qualificationId)}`, {
    method: "PUT",
    body: validUntil === undefined ? {} : { validUntil },
  });
}

export function removeInstructorQualification(
  instructorId: string,
  qualificationId: string,
  fetcher: ApiFetcher = apiFetch,
): Promise<void> {
  return fetcher<void>(`${instructorPath(instructorId)}/qualifications/${encodeURIComponent(qualificationId)}`, {
    method: "DELETE",
  });
}

export function createAvailability(
  instructorId: string,
  dto: CreateAvailability,
  fetcher: ApiFetcher = apiFetch,
): Promise<Availability> {
  return fetcher<Availability>(`${instructorPath(instructorId)}/availabilities`, { method: "POST", body: dto });
}

export function updateAvailability(
  id: string,
  dto: UpdateAvailability,
  fetcher: ApiFetcher = apiFetch,
): Promise<Availability> {
  return fetcher<Availability>(`/availabilities/${encodeURIComponent(id)}`, { method: "PATCH", body: dto });
}

export function deleteAvailability(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`/availabilities/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** 409 «Der Antrag ist bereits entschieden.» unless the availability is still `requested`. */
export function approveAvailability(id: string, fetcher: ApiFetcher = apiFetch): Promise<Availability> {
  return fetcher<Availability>(`/availabilities/${encodeURIComponent(id)}/approve`, { method: "POST", body: {} });
}

export function rejectAvailability(id: string, fetcher: ApiFetcher = apiFetch): Promise<Availability> {
  return fetcher<Availability>(`/availabilities/${encodeURIComponent(id)}/reject`, { method: "POST", body: {} });
}
