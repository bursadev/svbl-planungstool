import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import type { StatusTone } from "@/components/data";
import type { CourseRow, CourseStatus } from "@/lib/api/courses";

export const COURSE_STATUS_LABELS: Record<CourseStatus, string> = {
  draft: "Entwurf",
  planned: "geplant",
  confirmed: "bestätigt",
  cancelled: "abgesagt",
};

type Dated = Pick<CourseRow, "status" | "startsOn" | "endsOn">;

/** A confirmed course whose last day is over. */
export function isDone(course: Dated): boolean {
  const today = format(new Date(), "yyyy-MM-dd");
  return course.status === "confirmed" && (course.endsOn ?? course.startsOn ?? "9999") < today;
}

/** The status as the planner reads it: a confirmed course is «laufend» or «durchgeführt» by its dates. */
export function courseStatusLabel(course: Dated): string {
  if (course.status !== "confirmed" || !course.startsOn) return COURSE_STATUS_LABELS[course.status];
  const today = format(new Date(), "yyyy-MM-dd");
  if ((course.endsOn ?? course.startsOn) < today) return "durchgeführt";
  return course.startsOn <= today ? "laufend" : "bestätigt";
}

/** Handoff colours: cancelled and done grey, no instructor yellow, planned blue, the rest green. */
export function courseTone(course: Dated & Pick<CourseRow, "instructors">): StatusTone {
  if (course.status === "cancelled" || course.status === "draft" || isDone(course)) return "muted";
  if (course.instructors.length === 0) return "warn";
  if (course.status === "planned") return "accent";
  return "ok";
}

/** «Di 2.3.2027» for one day, «Mo–Do 1.3.–4.3.2027» for a span; «—» without days. */
export function formatDayRange(startsOn: string | null, endsOn: string | null): string {
  if (!startsOn) return "—";
  const start = parseISO(startsOn);
  const end = parseISO(endsOn ?? startsOn);
  const weekday = (d: Date) => format(d, "EEEEEE", { locale: de });
  if (startsOn === endsOn || !endsOn) return `${weekday(start)} ${format(start, "d.M.yyyy")}`;
  return `${weekday(start)}–${weekday(end)} ${format(start, "d.M.")}–${format(end, "d.M.yyyy")}`;
}

/** «Imhof, Keller» or «—». */
export function instructorNames(course: Pick<CourseRow, "instructors">): string {
  return course.instructors.map((i) => i.lastName).join(", ") || "—";
}
