import { Track } from '../../database/enums.js';
import type { IsoDate, SnapshotClass, SnapshotCohort } from './types.js';

/**
 * Date arithmetic of the engine. Everything runs on UTC timestamps of ISO
 * date strings, so daylight-saving changes cannot shift a day.
 */

const DAY_MS = 86_400_000;

function toUtc(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** ISO weekday: Monday = 1 … Sunday = 7. */
export function isoWeekday(date: IsoDate): number {
  const day = new Date(toUtc(date)).getUTCDay();
  return day === 0 ? 7 : day;
}

export function mondayOf(date: IsoDate): IsoDate {
  return addDays(date, 1 - isoWeekday(date));
}

/** ISO 8601 week: the week that contains the Thursday decides the year. */
export function isoWeek(date: IsoDate): { year: number; week: number } {
  const thursday = addDays(mondayOf(date), 3);
  const year = Number(thursday.slice(0, 4));
  const week1Monday = mondayOf(`${year}-01-04`);
  const week =
    Math.round((toUtc(thursday) - toUtc(week1Monday)) / (7 * DAY_MS)) + 1;
  return { year, week };
}

/** Every date from `from` to `to`, both inclusive. */
export function datesBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let t = toUtc(from); t <= toUtc(to); t += DAY_MS) out.push(fromUtc(t));
  return out;
}

/** The Monday of every ISO week that touches `[from, to]`. */
export function mondaysBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let monday = mondayOf(from); monday <= to; monday = addDays(monday, 7)) {
    out.push(monday);
  }
  return out;
}

/** Swiss short date «4.3.2027», or «4.3.» without the year. */
export function formatDate(date: IsoDate, opts?: { year?: boolean }): string {
  const [y, m, d] = date.split('-').map(Number);
  return opts?.year === false ? `${d}.${m}.` : `${d}.${m}.${y}`;
}

/** Calendar year the school year of `date` starts in: August to December → that year, else the year before. */
export function schoolYearStart(date: IsoDate): number {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month >= 8 ? year : year - 1;
}

/** «2026/27» for the school year that starts in August 2026. */
export function formatSchoolYear(start: number): string {
  return `${start}/${String(start + 1).slice(-2)}`;
}

/** A Jahrgang's label: its first school year and the Lehrgang, «2026/27 EFZ». */
export function cohortLabel(track: Track, startYear: number): string {
  return `${formatSchoolYear(startYear)} ${track.toUpperCase()}`;
}

/** Semesters of a Lehrgang: EFZ 6 (three years), EBA 4 (two years). */
export function lastSemester(track: Track): number {
  return track === Track.Eba ? 4 : 6;
}

/** Spring semester: 1 February to 31 July; the autumn semester runs 1 August to 31 January. */
function isSpring(date: IsoDate): boolean {
  const month = Number(date.slice(5, 7));
  return month >= 2 && month <= 7;
}

/**
 * Semester of a cohort on `date`: `2 · (schoolYearStart − startYear) + (spring ? 2 : 1)`;
 * null when the cohort has not started yet or has finished (EFZ 6 semesters, EBA 4).
 */
export function cohortSemester(
  cohort: Pick<SnapshotCohort, 'startYear' | 'track'>,
  date: IsoDate,
): number | null {
  const semester =
    2 * (schoolYearStart(date) - cohort.startYear) + (isSpring(date) ? 2 : 1);
  return semester >= 1 && semester <= lastSemester(cohort.track)
    ? semester
    : null;
}

/** Dates of semester `n` of a cohort: odd ones 1.8.–31.1., even ones 1.2.–31.7. */
export function semesterRange(
  cohort: Pick<SnapshotCohort, 'startYear'>,
  semester: number,
): { startsOn: IsoDate; endsOn: IsoDate } {
  const year = cohort.startYear + Math.floor((semester - 1) / 2);
  return semester % 2 === 1
    ? { startsOn: `${year}-08-01`, endsOn: `${year + 1}-01-31` }
    : { startsOn: `${year + 1}-02-01`, endsOn: `${year + 1}-07-31` };
}

/** One semester of a cohort as far as it lies inside a planning period. */
export interface SemesterSlice {
  semester: number;
  startsOn: IsoDate;
  endsOn: IsoDate;
}

/**
 * The semesters of a cohort that overlap the period, earliest first, each cut to the period.
 * A run over a school year gives two slices, a sliding window over 12 months two or three.
 */
export function cohortSemestersIn(
  cohort: Pick<SnapshotCohort, 'startYear' | 'track'>,
  period: { startsOn: IsoDate; endsOn: IsoDate },
): SemesterSlice[] {
  const slices: SemesterSlice[] = [];
  for (let semester = 1; semester <= lastSemester(cohort.track); semester++) {
    const range = semesterRange(cohort, semester);
    const startsOn =
      range.startsOn > period.startsOn ? range.startsOn : period.startsOn;
    const endsOn = range.endsOn < period.endsOn ? range.endsOn : period.endsOn;
    if (startsOn <= endsOn) slices.push({ semester, startsOn, endsOn });
  }
  return slices;
}

/** The weekdays a class is at school in the given school year (the latest earlier year when that one is missing). */
export function blockedWeekdaysIn(
  cls: Pick<SnapshotClass, 'blockedWeekdays' | 'blockedWeekdaysByYear'>,
  schoolYear: number,
): number[] {
  return cls.blockedWeekdaysByYear?.[schoolYear] ?? cls.blockedWeekdays;
}

/** Easter Sunday (Gregorian, Meeus/Jones/Butcher). */
function easterSunday(year: number): IsoDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return fromUtc(Date.UTC(year, month - 1, day));
}

/** The national holidays of Switzerland; no course day falls on them. */
export function publicHolidays(year: number): IsoDate[] {
  const easter = easterSunday(year);
  return [
    `${year}-01-01`,
    addDays(easter, -2), // Karfreitag
    addDays(easter, 1), // Ostermontag
    addDays(easter, 39), // Auffahrt
    addDays(easter, 50), // Pfingstmontag
    `${year}-08-01`,
    `${year}-12-25`,
    `${year}-12-26`,
  ];
}

export interface DayPatternRequest {
  /** Monday of the week the course starts in. */
  weekMonday: IsoDate;
  durationDays: number;
  maySpanWeeks: boolean;
  /** ISO weekdays the group is at school. */
  blockedWeekdays: ReadonlySet<number>;
  holidays: ReadonlySet<IsoDate>;
  /** Patterns starting before this date are dropped. */
  notBefore?: IsoDate;
}

/**
 * Every list of course dates that starts in the given week, earliest first.
 * Weekday courses run on consecutive Monday–Friday days: a holiday or a
 * school day breaks the block («zusammenhängend», handoff), only a weekend
 * may be skipped, and only when the course type may span weeks.
 */
export function dayPatterns(req: DayPatternRequest): IsoDate[][] {
  const {
    weekMonday,
    durationDays,
    maySpanWeeks,
    blockedWeekdays,
    holidays,
    notBefore,
  } = req;
  if (durationDays < 1) return [];

  const usable = (date: IsoDate): boolean => {
    const weekday = isoWeekday(date);
    return weekday <= 5 && !blockedWeekdays.has(weekday) && !holidays.has(date);
  };
  const out: IsoDate[][] = [];
  for (let offset = 0; offset < 5; offset++) {
    const start = addDays(weekMonday, offset);
    if (!usable(start) || (notBefore !== undefined && start < notBefore)) {
      continue;
    }
    const dates = [start];
    let cursor = start;
    let contiguous = true;
    while (dates.length < durationDays) {
      cursor = addDays(cursor, 1);
      if (isoWeekday(cursor) > 5) {
        if (!maySpanWeeks) {
          contiguous = false;
          break;
        }
        continue;
      }
      if (!usable(cursor)) {
        contiguous = false;
        break;
      }
      dates.push(cursor);
    }
    if (contiguous) out.push(dates);
  }
  return out;
}
