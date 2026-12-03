import { addYears, format, parseISO, subDays } from "date-fns";
import { de } from "date-fns/locale";
import { formatSchoolYear, schoolYearOf } from "@/lib/format";
import type { StatusTone } from "@/components/data";
import type { IssueKind, PlanningRun, PlanningRunStage, ReadinessRule } from "@/lib/api/planning-runs";

/** The steps the planner walks through; `committed` is the state after step 4, shown as «Übernahme». */
export const STAGES: PlanningRunStage[] = ["classes", "demand", "schedule", "staffing", "committed"];

export const STAGE_LABELS: Record<PlanningRunStage, string> = {
  classes: "Klassen",
  demand: "Bedarf",
  schedule: "Termine & Räume",
  staffing: "Ausbilder",
  committed: "Übernahme",
};

export const READINESS_LABELS: Record<ReadinessRule, string> = {
  time_windows: "Zeitfenster",
  prerequisites: "Voraussetzungen",
  school_days: "Schultage",
  variants: "Varianten",
  semesters: "Semester",
  requirements: "Anforderungen",
  devices: "Geräte",
  availability: "Abwesenheiten",
  uk_locations: "ÜK-Standorte",
  holidays: "Feiertage",
};

export const ISSUE_KIND_LABELS: Record<IssueKind, string> = {
  unplannable: "nicht planbar",
  unstaffed: "ohne Ausbilder",
  below_minimum: "unter Minimum",
  unassigned_apprentice: "Lernende ohne Platz",
};

export const WEEKDAY_SHORT = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Index of the furthest step with data; 0 (Klassen) for a fresh run. */
export function reachedStage(run: PlanningRun): number {
  if (run.status === "committed") return STAGES.length - 1;
  return STAGES.indexOf(run.stage);
}

/** «neu» · «in Arbeit» · «übernommen» · «verworfen» with the handoff colours. */
export function runStatus(run: PlanningRun): { label: string; tone: StatusTone } {
  if (run.status === "committed") return { label: "übernommen", tone: "ok" };
  if (run.status === "discarded") return { label: "verworfen", tone: "muted" };
  return reachedStage(run) === 0 ? { label: "neu", tone: "muted" } : { label: "in Arbeit", tone: "accent" };
}

/** «Feb 2027 – Jul 2027» */
export function formatPeriod(startsOn: string, endsOn: string): string {
  const month = (d: string) => format(parseISO(d), "MMM yyyy", { locale: de }).replace(".", "");
  return `${month(startsOn)} – ${month(endsOn)}`;
}

/** The school years a period touches: «2026/27», or «2026/27–2027/28» for a sliding window across August. */
export function schoolYearLabel(startsOn: string, endsOn: string): string {
  const first = schoolYearOf(startsOn);
  const last = schoolYearOf(endsOn);
  return first === last ? first : `${first}–${last}`;
}

type RunPeriod = { label: string; periodStartsOn: string; periodEndsOn: string };

/** Whole school years from `first`, 1.8.–31.7.: «Schuljahr 2026/27». */
export function schoolYearPeriods(first: number, count: number): RunPeriod[] {
  return Array.from({ length: count }, (_, i) => first + i).map((year) => ({
    label: `Schuljahr ${formatSchoolYear(year)}`,
    periodStartsOn: `${year}-08-01`,
    periodEndsOn: `${year + 1}-07-31`,
  }));
}

/** A sliding window of 12 months from `startsOn` (to the day before the same date a year later); null for an invalid date. */
export function rollingPeriod(startsOn: string): RunPeriod | null {
  const start = parseISO(startsOn);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || Number.isNaN(start.getTime())) return null;
  const periodEndsOn = format(subDays(addYears(start, 1), 1), "yyyy-MM-dd");
  return { label: `12 Monate ab ${format(start, "d.M.yyyy")}`, periodStartsOn: startsOn, periodEndsOn };
}

/** «Schule Di+Do», «kein Schultag bekannt» */
export function schoolDaysLabel(blockedWeekdays: number[]): string {
  return blockedWeekdays.length ? `Schule ${blockedWeekdays.map((d) => WEEKDAY_SHORT[d]).join("+")}` : "kein Schultag bekannt";
}
