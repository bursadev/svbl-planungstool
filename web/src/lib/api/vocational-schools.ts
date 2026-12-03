import { apiFetch } from "./client";
import { withQuery } from "./query";
import type { ApiFetcher } from "./request";
import { fetchPage, type ListPageParams, type Page } from "./tabular";
import type { Language } from "../format";

/** One school day of a class in one school year. */
export type SchoolClassDay = {
  id: string;
  /** Year in which the school year starts (August): 2026 for 2026/27. */
  schoolYearStart: number;
  /** ISO weekday, 1 = Montag … 7 = Sonntag. */
  weekday: number;
};

export type SchoolClass = {
  id: string;
  code: string;
  /** The Jahrgang of the class: the one its learners belong to; null without learners. */
  cohort: { id: string; label: string } | null;
  /** Sorted by school year, then weekday. */
  days: SchoolClassDay[];
  /** Active apprentices in this class. */
  apprenticeCount: number;
  /** Apprentices in any status; a class with apprentices cannot be deleted. */
  apprenticeTotal: number;
};

/** `GET /school-classes/:id`: one class with its school. */
export type SchoolClassDetail = SchoolClass & {
  school: { id: string; name: string };
};

/** `GET /vocational-schools` and `GET /vocational-schools/:id`; both include the classes. */
export type VocationalSchool = {
  id: string;
  name: string;
  /** Language of instruction; the course language of its apprentices. */
  language: Language;
  /** The ÜK-Standort the school's apprentices are planned at. */
  nearestLocation: { id: string; code: string; name: string };
  active: boolean;
  /** Sorted by code. */
  classes: SchoolClass[];
  /** Active apprentices at this school. */
  apprenticeCount: number;
  /** Apprentices in any status; a school with classes or apprentices can only be archived. */
  apprenticeTotal: number;
};

export type CreateVocationalSchool = {
  name: string;
  language: Language;
  nearestLocationId: string;
  active?: boolean;
};

export type UpdateVocationalSchool = Partial<CreateVocationalSchool>;

export type CreateSchoolClass = { code: string };

export type UpdateSchoolClass = Partial<CreateSchoolClass>;

/** `PUT /school-classes/:id/days`: replaces the days of one school year, other years stay. */
export type ReplaceSchoolClassDays = {
  schoolYearStart: number;
  days: { weekday: number }[];
};

/** Filters of `GET /vocational-schools` and its CSV export; `q` matches the name and the ÜK-Standort. */
export type VocationalSchoolFilters = ListPageParams & {
  q?: string;
  language?: Language;
  nearestLocationId?: string;
};

export const VOCATIONAL_SCHOOLS_PATH = "/vocational-schools";

/** The filters as API query parameters (also for «Gefilterte Ansicht exportieren»). */
export function vocationalSchoolQuery(
  filters: VocationalSchoolFilters = {},
): Record<string, string | number | undefined> {
  return { ...filters };
}

/**
 * Berufsschulen sorted by name, each with its classes; all of them unless `page` is set. Defaults
 * to the browser client; Server Components pass `serverApiFetch` from `@/lib/api/server`.
 */
export function listVocationalSchools(
  filters: VocationalSchoolFilters = {},
  fetcher: ApiFetcher = apiFetch,
): Promise<VocationalSchool[]> {
  return fetcher<VocationalSchool[]>(withQuery(VOCATIONAL_SCHOOLS_PATH, vocationalSchoolQuery(filters)));
}

/** One page of Berufsschulen with the total number of matches. */
export function listVocationalSchoolsPage(
  filters: VocationalSchoolFilters,
  fetcher: ApiFetcher = apiFetch,
): Promise<Page<VocationalSchool>> {
  return fetchPage<VocationalSchool>(withQuery(VOCATIONAL_SCHOOLS_PATH, vocationalSchoolQuery(filters)), fetcher);
}

/** One Berufsschule with its classes; throws `ApiError` 404 when it does not exist. */
export function getVocationalSchool(id: string, fetcher: ApiFetcher = apiFetch): Promise<VocationalSchool> {
  return fetcher<VocationalSchool>(`/vocational-schools/${encodeURIComponent(id)}`);
}

export function createVocationalSchool(
  dto: CreateVocationalSchool,
  fetcher: ApiFetcher = apiFetch,
): Promise<VocationalSchool> {
  return fetcher<VocationalSchool>("/vocational-schools", {
    method: "POST",
    body: dto,
  });
}

export function updateVocationalSchool(
  id: string,
  dto: UpdateVocationalSchool,
  fetcher: ApiFetcher = apiFetch,
): Promise<VocationalSchool> {
  return fetcher<VocationalSchool>(`/vocational-schools/${encodeURIComponent(id)}`, { method: "PATCH", body: dto });
}

/** Hard delete; 409 with a message while classes or apprentices still reference the school. */
export function deleteVocationalSchool(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`/vocational-schools/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/** 409 when the code already exists at that school. */
export function createSchoolClass(
  schoolId: string,
  dto: CreateSchoolClass,
  fetcher: ApiFetcher = apiFetch,
): Promise<SchoolClass> {
  return fetcher<SchoolClass>(`/vocational-schools/${encodeURIComponent(schoolId)}/classes`, {
    method: "POST",
    body: dto,
  });
}

export function updateSchoolClass(
  id: string,
  dto: UpdateSchoolClass,
  fetcher: ApiFetcher = apiFetch,
): Promise<SchoolClass> {
  return fetcher<SchoolClass>(`/school-classes/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: dto,
  });
}

/** One class with its school and school days; throws `ApiError` 404 when it does not exist. */
export function getSchoolClass(id: string, fetcher: ApiFetcher = apiFetch): Promise<SchoolClassDetail> {
  return fetcher<SchoolClassDetail>(`/school-classes/${encodeURIComponent(id)}`);
}

/** Hard delete; 409 with a message while apprentices still reference the class. */
export function deleteSchoolClass(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`/school-classes/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/** Replaces the school days of one school year; returns the class with all its days. */
export function replaceSchoolClassDays(
  id: string,
  dto: ReplaceSchoolClassDays,
  fetcher: ApiFetcher = apiFetch,
): Promise<SchoolClass> {
  return fetcher<SchoolClass>(`/school-classes/${encodeURIComponent(id)}/days`, { method: "PUT", body: dto });
}

/** Deletes the classes of a school that have no Lernende; answers how many went. */
export function deleteEmptySchoolClasses(
  schoolId: string,
  fetcher: ApiFetcher = apiFetch,
): Promise<{ deleted: number }> {
  return fetcher<{ deleted: number }>(`${VOCATIONAL_SCHOOLS_PATH}/${encodeURIComponent(schoolId)}/classes/empty`, {
    method: "DELETE",
  });
}

/** One changed field of a history entry, as shown to the user. */
export type SchoolChange = { label: string; before: string | null; after: string | null };

/** One entry of `GET /vocational-schools/:id/history`, newest first. */
export type SchoolHistoryEntry = {
  id: string;
  /** The school itself, one of its classes, a class's school days, or a Lernende import. */
  kind: "school" | "class" | "days" | "import";
  /** `create`, `update`, `delete`, `archive`, `restore`, `replace_days`, `import_apprentices`. */
  action: string;
  occurredAt: string;
  actor: string | null;
  summary: string;
  changes: SchoolChange[];
};

/** The history of a school with its classes and imports; planners and admins only. */
export function getSchoolHistory(id: string, fetcher: ApiFetcher = apiFetch): Promise<SchoolHistoryEntry[]> {
  return fetcher<SchoolHistoryEntry[]>(`${VOCATIONAL_SCHOOLS_PATH}/${encodeURIComponent(id)}/history`);
}

/** How an import row found the Lernende/r it updates. */
export type ApprenticeMatch = "ahv" | "email" | "birthDate" | "name";

/** What `POST /vocational-schools/:id/apprentices/import` answers, for the check and the real run. */
export type ApprenticeImportReport = {
  dryRun: boolean;
  written: boolean;
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  /** Classes the file names that the school does not have yet; the import creates them. */
  newClasses: string[];
  /** Line = row number in Excel. */
  errors: { line: number; column: string | null; message: string }[];
  moreErrors: number;
  rows: {
    line: number;
    action: "create" | "update" | "unchanged";
    label: string;
    classCode: string;
    match: ApprenticeMatch | null;
    /** «Klasse: LOF25a → LOF26a». */
    changes: string[];
  }[];
};

export type ImportApprentices = {
  /** The file's bytes, base64. */
  file: string;
  fileName: string;
  cohortId: string;
  /** Import on a class page: every row goes into this class. */
  schoolClassId?: string;
};

/** Checks (`dryRun`) or imports a school's Excel or CSV file of Lernende. */
export function importApprentices(
  schoolId: string,
  body: ImportApprentices,
  dryRun: boolean,
  fetcher: ApiFetcher = apiFetch,
): Promise<ApprenticeImportReport> {
  return fetcher<ApprenticeImportReport>(
    `${VOCATIONAL_SCHOOLS_PATH}/${encodeURIComponent(schoolId)}/apprentices/import?dryRun=${dryRun}`,
    { method: "POST", body },
  );
}
