import { format, getISOWeek, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import type { UserRole } from "./roles";

/** A `Date` or an ISO 8601 string (`2026-10-01` or a full timestamp). */
export type DateInput = Date | string;

function toDate(value: DateInput): Date {
  return typeof value === "string" ? parseISO(value) : value;
}

/** Swiss short date: `1.10.2026`. */
export function formatDate(value: DateInput): string {
  return format(toDate(value), "d.M.yyyy");
}

/** Swiss short date with time: `1.10.2026, 14:05`. */
export function formatDateTime(value: DateInput): string {
  return format(toDate(value), "d.M.yyyy, HH:mm");
}

/** Short date with two-letter German weekday: `Do 1.10.2026`. */
export function formatDateWithWeekday(value: DateInput): string {
  return format(toDate(value), "EEEEEE d.M.yyyy", { locale: de });
}

/** ISO 8601 week number (weeks start on Monday): 40 for 1.10.2026. */
export function isoWeek(value: DateInput): number {
  return getISOWeek(toDate(value));
}

/** ISO week as shown in the UI: `KW 40`. */
export function formatIsoWeek(value: DateInput): string {
  return `KW ${isoWeek(value)}`;
}

export type Language = "de" | "fr" | "it";

export const LANGUAGE_LABELS: Record<Language, string> = {
  de: "Deutsch",
  fr: "Französisch",
  it: "Italienisch",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  planner: "Planung",
  sales: "Sales",
  management: "Geschäftsleitung",
  instructor: "Ausbilder",
  admin: "Admin",
};

export type Track = "efz" | "eba";

export const TRACK_LABELS: Record<Track, string> = {
  efz: "EFZ",
  eba: "EBA",
};

/** «2026/27» for the school year that starts in August 2026. */
export function formatSchoolYear(start: number): string {
  return `${start}/${String(start + 1).slice(-2)}`;
}

/** The school year runs August to July: October 2026 → 2026, March 2027 → 2026. */
export function currentSchoolYearStart(today: Date = new Date()): number {
  return today.getMonth() >= 7 ? today.getFullYear() : today.getFullYear() - 1;
}

/** The school year of a date: «2026/27» for anything from August 2026 to July 2027. */
export function schoolYearOf(value: DateInput): string {
  return formatSchoolYear(currentSchoolYearStart(toDate(value)));
}

/**
 * School years for a picker, newest first: `back` years before the current one up to `ahead`
 * after it, plus any `extra` years (e.g. the value being edited) outside that range.
 */
export function schoolYearRange(back: number, ahead: number, extra: number[] = []): number[] {
  const current = currentSchoolYearStart();
  const years = new Set(extra.filter((year) => Number.isInteger(year)));
  for (let year = current - back; year <= current + ahead; year++) years.add(year);
  return [...years].sort((a, b) => b - a);
}

/** A Jahrgang as a select value: `efz:2026` (Lehrgang and Lehrbeginn). */
export type CohortKey = `${Track}:${number}`;

export function cohortKey(cohort: { track: Track; startYear: number }): CohortKey {
  return `${cohort.track}:${cohort.startYear}`;
}

export function parseCohortKey(key: string): { track: Track; startYear: number } | null {
  const match = /^(efz|eba):(\d{4})$/.exec(key);
  return match ? { track: match[1] as Track, startYear: Number(match[2]) } : null;
}

/**
 * Jahrgänge to pick for new Lernende, «2026/27 EFZ», newest first and EFZ before EBA: the Lehrbeginn
 * from three school years back to next year. The Jahrgang is created on saving if it does not exist.
 */
export function cohortChoices(): { value: CohortKey; label: string }[] {
  return schoolYearRange(3, 1).flatMap((year) =>
    (["efz", "eba"] as const).map((track) => ({
      value: cohortKey({ track, startYear: year }),
      label: `${formatSchoolYear(year)} ${TRACK_LABELS[track]}`,
    })),
  );
}
