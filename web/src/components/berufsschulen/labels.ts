import type { SchoolClassDay } from "@/lib/api/vocational-schools";
import { formatSchoolYear } from "@/lib/format";
import { WEEKDAY_SHORT_LABELS, type Weekday } from "@/lib/labels";

function shortWeekday(weekday: number): string {
  return WEEKDAY_SHORT_LABELS[weekday as Weekday] ?? String(weekday);
}

/** One line per school year, oldest first: `2026/27: Di, Do`. Empty when the class has no days. */
export function formatClassDays(days: SchoolClassDay[]): string[] {
  const byYear = new Map<number, SchoolClassDay[]>();
  for (const day of days) {
    const list = byYear.get(day.schoolYearStart) ?? [];
    list.push(day);
    byYear.set(day.schoolYearStart, list);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, list]) => {
      const parts = [...list].sort((a, b) => a.weekday - b.weekday).map((day) => shortWeekday(day.weekday));
      return `${formatSchoolYear(year)}: ${parts.join(", ")}`;
    });
}
