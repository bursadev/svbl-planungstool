import { apiFetch } from "./client";
import { withQuery } from "./query";
import type { ApiFetcher } from "./request";
import { fetchPage, type ListPageParams, type Page } from "./tabular";
import type { Language } from "../format";

export type EmploymentType = "employee" | "freelancer";
export type InstructorStatus = "active" | "inactive";
export type CertificateStatus = "valid" | "expiring" | "expired";
export type AvailabilityKind = "vacation" | "training" | "sick" | "blocked" | "available";
export type AvailabilityStatus = "requested" | "approved" | "rejected";
export type AvailabilitySource = "manual" | "request" | "import";

export type InstructorLocationRef = { id: string; code: string; name: string };
export type InstructorSkillRef = { id: string; name: string };

/** One row of `GET /instructors`, sorted by last and first name unless `sort` says otherwise. */
export type InstructorRow = {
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
  skills: InstructorSkillRef[];
};

/** A certificate with its type and the status derived for today (`warningLeadDays` of the type). */
export type InstructorCertificate = {
  id: string;
  certificateType: { id: string; code: string; name: string; issuer: string | null; warningLeadDays: number };
  issuedOn: string;
  validUntil: string | null;
  documentUrl: string | null;
  notes: string | null;
  status: CertificateStatus;
  /** Days until `validUntil` (negative when expired); `null` for certificates that never expire. */
  daysLeft: number | null;
};

export type Availability = {
  id: string;
  instructorId: string;
  startsOn: string;
  endsOn: string;
  kind: AvailabilityKind;
  status: AvailabilityStatus;
  source: AvailabilitySource;
  requestedByUserId: string | null;
  decidedByUserId: string | null;
  decidedAt: string | null;
  note: string | null;
};

/** `GET /instructors/:id`: the row plus certificates (by validity) and availabilities (newest first). */
export type Instructor = InstructorRow & {
  certificates: InstructorCertificate[];
  availabilities: Availability[];
};

/**
 * Filters of `GET /instructors`. Archived Ausbilder are the inactive ones, so
 * the screen uses `archive`; `status` stays for other callers.
 */
export type InstructorFilters = ListPageParams & {
  /** Words matched against name, e-mail, phone and home location. */
  q?: string;
  skillId?: string;
  language?: Language;
  /** Instructors whose home location this is. */
  locationId?: string;
  employmentType?: EmploymentType;
  status?: InstructorStatus;
  /** Has a certificate of this type. */
  certificateTypeId?: string;
  /** Has a certificate in this state today (with `certificateTypeId`: the same certificate). */
  certificateStatus?: CertificateStatus;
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

export type CreateCertificate = {
  certificateTypeId: string;
  issuedOn: string;
  /** Omitted: computed from the type's validity years; `null`: never expires. */
  validUntil?: string | null;
  documentUrl?: string | null;
  notes?: string | null;
};

export type UpdateCertificate = Partial<CreateCertificate>;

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

/** One Ausbilder with skills, certificates and availabilities; throws `ApiError` 404 when unknown. */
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

/** Hard delete including skills, certificates and availabilities; 409 while assignments reference the Ausbilder. */
export function deleteInstructor(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(instructorPath(id), { method: "DELETE" });
}

export type InstructorChange = { label: string; before: string | null; after: string | null };

/** One entry of `GET /instructors/:id/history`, newest first. */
export type InstructorHistoryEntry = {
  id: string;
  /** The Ausbilder itself, its skills, a certificate, an absence or an assignment to a course. */
  kind: "instructor" | "skills" | "certificate" | "absence" | "assignment";
  /** `create`, `update`, `delete`, `approve`, `reject`, `confirm`, `replace_skills`, … */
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

/** Replaces the whole skill set. */
export function replaceInstructorSkills(
  id: string,
  skillIds: string[],
  fetcher: ApiFetcher = apiFetch,
): Promise<Instructor> {
  return fetcher<Instructor>(`${instructorPath(id)}/skills`, { method: "PUT", body: { skillIds } });
}

export function createCertificate(
  instructorId: string,
  dto: CreateCertificate,
  fetcher: ApiFetcher = apiFetch,
): Promise<InstructorCertificate> {
  return fetcher<InstructorCertificate>(`${instructorPath(instructorId)}/certificates`, {
    method: "POST",
    body: dto,
  });
}

export function updateCertificate(
  id: string,
  dto: UpdateCertificate,
  fetcher: ApiFetcher = apiFetch,
): Promise<InstructorCertificate> {
  return fetcher<InstructorCertificate>(`/instructor-certificates/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: dto,
  });
}

export function deleteCertificate(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`/instructor-certificates/${encodeURIComponent(id)}`, { method: "DELETE" });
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
