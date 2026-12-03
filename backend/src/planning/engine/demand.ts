import {
  ApprenticeStatus,
  CourseStatus,
  RoomPurpose,
} from '../../database/enums.js';
import {
  blockedWeekdaysIn,
  dayPatterns,
  schoolYearStart,
  type SemesterSlice,
} from './calendar.js';
import { isVariantModule, periodScope, type Period } from './readiness.js';
import type {
  IsoDate,
  PlanningSnapshot,
  SnapshotApprentice,
  SnapshotModule,
} from './types.js';

/** Step 1 of a run: the apprentices needing one module at one location, grouped by their school days. */
export interface DemandGroup {
  key: string;
  cohortId: string;
  moduleId: string;
  courseTypeId: string;
  /** The module's semester, cut to the run's period: the courses must take place inside it. */
  window: { startsOn: IsoDate; endsOn: IsoDate };
  locationId: string;
  language: SnapshotApprentice['language'];
  /** ISO weekdays no course day may fall on. */
  blockedWeekdays: number[];
  memberIds: string[];
  classIds: string[];
  /** Free seats of existing courses counted against the members (decision 1). */
  existingFreeSeats: number;
  /** Members that still need a seat in a new course. */
  participantCount: number;
  coursesNeeded: number;
  /** Balanced sizes of the courses to create, e.g. [9, 8, 8]. */
  sizes: number[];
  notes: string[];
}

export interface DemandResult {
  groups: DemandGroup[];
  /** Apprentices with an uncovered module of an earlier semester (counted, not planned). */
  catchUps: number;
  skippedVariantModules: string[];
  apprenticesWithoutClass: number;
}

function codeOf(snapshot: PlanningSnapshot, module: SnapshotModule): string {
  return (
    snapshot.courseTypes.get(module.courseTypeId)?.code ?? module.courseTypeId
  );
}

/**
 * Modules of the apprentice's track still to attend: those of the semesters in the run, and the
 * catch-ups of semesters before the first of them.
 */
export function openModules(
  apprentice: SnapshotApprentice,
  semesters: number[],
  snapshot: PlanningSnapshot,
): { current: SnapshotModule[]; catchUp: SnapshotModule[] } {
  const first = Math.min(...semesters);
  const covered = new Set(apprentice.coveredCourseTypeIds);
  const modules = [...snapshot.modules.values()]
    .filter(
      (m) =>
        m.track === apprentice.track && !isVariantModule(codeOf(snapshot, m)),
    )
    .filter((m) => !covered.has(m.courseTypeId))
    .sort((a, b) => a.semester - b.semester || a.sequence - b.sequence);
  return {
    current: modules.filter((m) => semesters.includes(m.semester)),
    catchUp: modules.filter((m) => m.semester < first),
  };
}

/**
 * Balanced course sizes: `ceil(n × (1 + buffer) / max)` courses whose sizes differ by at most one.
 * The buffer adds courses, not participants: the sizes still sum to `participants`, so every
 * course keeps free seats. A group below `min` still gets one course.
 */
export function sizeCourses(
  participants: number,
  max: number,
  min: number | null,
  bufferPercent = 0,
): number[] {
  void min;
  if (participants <= 0) return [];
  const planned = participants * (1 + Math.max(0, bufferPercent) / 100);
  const k = Math.min(
    participants,
    Math.max(1, Math.ceil(planned / Math.max(1, max))),
  );
  const base = Math.floor(participants / k);
  const rest = participants % k;
  return Array.from({ length: k }, (_, i) => base + (i < rest ? 1 : 0));
}

/**
 * Seats of one course of the type at the location: the type's maximum, cut to the largest room
 * that fits (theory, or practice when the type needs devices). Rooms without a stated capacity do
 * not limit; a location without a fitting room keeps the type's maximum and scheduling reports it.
 */
export function seatsPerCourse(
  courseTypeId: string,
  locationId: string,
  snapshot: PlanningSnapshot,
): { seats: number; limitedByRoom: boolean } {
  const type = snapshot.courseTypes.get(courseTypeId);
  const max = type?.maxParticipants ?? 12;
  const purpose =
    type && type.requiredDevices.length > 0
      ? RoomPurpose.Practice
      : RoomPurpose.Theory;
  const rooms = [...snapshot.rooms.values()].filter(
    (r) =>
      r.locationId === locationId && r.active && r.purposes.includes(purpose),
  );
  if (rooms.length === 0 || rooms.some((r) => r.capacity === null)) {
    return { seats: max, limitedByRoom: false };
  }
  const largest = Math.max(...rooms.map((r) => r.capacity ?? 0));
  return largest > 0 && largest < max
    ? { seats: largest, limitedByRoom: true }
    : { seats: max, limitedByRoom: false };
}

export function compareGroups(
  snapshot: PlanningSnapshot,
  a: DemandGroup,
  b: DemandGroup,
): number {
  const cohort = (g: DemandGroup) =>
    snapshot.cohorts.get(g.cohortId)?.label ?? g.cohortId;
  const sequence = (g: DemandGroup) =>
    snapshot.modules.get(g.moduleId)?.sequence ?? 0;
  const location = (g: DemandGroup) =>
    snapshot.locations.get(g.locationId)?.code ?? g.locationId;
  return (
    cohort(a).localeCompare(cohort(b)) ||
    sequence(a) - sequence(b) ||
    location(a).localeCompare(location(b)) ||
    a.language.localeCompare(b.language) ||
    a.blockedWeekdays.join('+').localeCompare(b.blockedWeekdays.join('+'))
  );
}

/**
 * Groups the apprentices of the period's cohorts by (module, cohort,
 * location of the school, language, school days), plans each in the module's
 * semester within the period and nets the free seats of existing courses; then sizes the courses. A period over a school year plans
 * the modules of both semesters, each in its own semester and with the school
 * days of its school year. Groups come back sorted by cohort, module, location.
 */
export function generateDemand(
  snapshot: PlanningSnapshot,
  period: Period,
): DemandResult {
  const { cohorts } = periodScope(snapshot, period);
  const slicesOf = new Map(cohorts.map((c) => [c.cohort.id, c.semesters]));
  const groups = new Map<string, DemandGroup>();
  const skipped = new Set<string>();
  let catchUps = 0;
  let withoutClass = 0;

  const apprentices = [...snapshot.apprentices.values()]
    .filter(
      (a) => a.status === ApprenticeStatus.Active && slicesOf.has(a.cohortId),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const apprentice of apprentices) {
    const slices = slicesOf.get(apprentice.cohortId)!;
    const sliceOf = new Map<number, SemesterSlice>(
      slices.map((s) => [s.semester, s]),
    );
    const { current, catchUp } = openModules(
      apprentice,
      [...sliceOf.keys()],
      snapshot,
    );
    if (catchUp.length) catchUps++;
    for (const m of snapshot.modules.values()) {
      if (
        m.track === apprentice.track &&
        sliceOf.has(m.semester) &&
        isVariantModule(codeOf(snapshot, m))
      ) {
        skipped.add(codeOf(snapshot, m));
      }
    }
    const school = snapshot.schools.get(apprentice.schoolId);
    if (!school) continue;
    const cls = apprentice.schoolClassId
      ? snapshot.classes.get(apprentice.schoolClassId)
      : undefined;
    if (!cls) withoutClass++;
    for (const module of current) {
      const slice = sliceOf.get(module.semester)!;
      // The school days of the school year the module's semester falls in.
      const blocked = cls
        ? [...blockedWeekdaysIn(cls, schoolYearStart(slice.startsOn))].sort(
            (a, b) => a - b,
          )
        : [];
      const key = [
        module.id,
        apprentice.cohortId,
        school.nearestLocationId,
        apprentice.language,
        blocked.join('+'),
      ].join('|');
      let group = groups.get(key);
      if (!group) {
        group = {
          key,
          cohortId: apprentice.cohortId,
          moduleId: module.id,
          courseTypeId: module.courseTypeId,
          window: { startsOn: slice.startsOn, endsOn: slice.endsOn },
          locationId: school.nearestLocationId,
          language: apprentice.language,
          blockedWeekdays: blocked,
          memberIds: [],
          classIds: [],
          existingFreeSeats: 0,
          participantCount: 0,
          coursesNeeded: 0,
          sizes: [],
          notes: [],
        };
        groups.set(key, group);
      }
      group.memberIds.push(apprentice.id);
      if (cls && !group.classIds.includes(cls.id)) group.classIds.push(cls.id);
    }
  }

  const sorted = [...groups.values()].sort((a, b) =>
    compareGroups(snapshot, a, b),
  );
  netExistingSeats(sorted, snapshot);
  for (const group of sorted) sizeGroup(group, snapshot);
  return {
    groups: sorted,
    catchUps,
    skippedVariantModules: [...skipped].sort(),
    apprenticesWithoutClass: withoutClass,
  };
}

/** Free seats of existing courses (same type, location, language, first day inside the window) are handed to the groups in order, each seat once. */
function netExistingSeats(
  groups: DemandGroup[],
  snapshot: PlanningSnapshot,
): void {
  const pool = new Map<string, number>();
  const poolKey = (g: DemandGroup) =>
    `${g.courseTypeId}|${g.locationId}|${g.language}|${g.window.startsOn}|${g.window.endsOn}`;
  for (const group of groups) {
    const key = poolKey(group);
    if (!pool.has(key)) {
      let free = 0;
      for (const course of snapshot.courses.values()) {
        if (
          course.courseTypeId !== group.courseTypeId ||
          course.locationId !== group.locationId ||
          course.language !== group.language ||
          course.status === CourseStatus.Cancelled ||
          course.status === CourseStatus.Draft ||
          course.days.length === 0
        ) {
          continue;
        }
        const first = course.days[0].heldOn;
        if (first < group.window.startsOn || first > group.window.endsOn)
          continue;
        free += Math.max(0, course.capacity - course.booked);
      }
      pool.set(key, free);
    }
    const remaining = pool.get(key) ?? 0;
    const take = Math.min(remaining, group.memberIds.length);
    group.existingFreeSeats = take;
    pool.set(key, remaining - take);
    if (take > 0)
      group.notes.push(
        `${take} freie Plätze in bestehenden Kursen angerechnet`,
      );
  }
}

function sizeGroup(group: DemandGroup, snapshot: PlanningSnapshot): void {
  const type = snapshot.courseTypes.get(group.courseTypeId);
  group.participantCount = Math.max(
    0,
    group.memberIds.length - group.existingFreeSeats,
  );
  const { seats, limitedByRoom } = seatsPerCourse(
    group.courseTypeId,
    group.locationId,
    snapshot,
  );
  group.sizes = sizeCourses(
    group.participantCount,
    seats,
    type?.minParticipants ?? null,
    snapshot.scoring.bufferPercent,
  );
  group.coursesNeeded = group.sizes.length;
  if (limitedByRoom && group.participantCount > 0) {
    group.notes.push(`grösster Raum fasst ${seats} Plätze`);
  }
  const min = type?.minParticipants ?? null;
  if (
    min !== null &&
    group.participantCount > 0 &&
    group.participantCount < min
  ) {
    group.notes.push(`unter Minimum (${min})`);
  }
}
/** Whether a course of the type still finds a contiguous block in a plain week when these weekdays are blocked. */
export function fitsBlockedWeekdays(
  courseTypeId: string,
  blocked: ReadonlySet<number>,
  snapshot: PlanningSnapshot,
): boolean {
  const type = snapshot.courseTypes.get(courseTypeId);
  if (!type) return false;
  return (
    dayPatterns({
      weekMonday: '2027-03-01',
      durationDays: type.durationDays,
      maySpanWeeks: type.maySpanWeeks,
      blockedWeekdays: blocked,
      holidays: new Set(),
    }).length > 0
  );
}

/**
 * Merges groups of the same (module, cohort, location, language), smallest
 * first, as long as a course still fits outside the union of their school
 * days. Fewer, fuller courses; the packing keeps classes together later.
 */
export function mergeGroups(
  groups: DemandGroup[],
  snapshot: PlanningSnapshot,
): DemandGroup[] {
  const families = new Map<string, DemandGroup[]>();
  for (const group of groups) {
    const key = [
      group.moduleId,
      group.cohortId,
      group.locationId,
      group.language,
    ].join('|');
    const list = families.get(key) ?? [];
    list.push(group);
    families.set(key, list);
  }
  const merged: DemandGroup[] = [];
  for (const family of families.values()) {
    const result: DemandGroup[] = [];
    for (const group of [...family].sort(
      (a, b) =>
        a.memberIds.length - b.memberIds.length || a.key.localeCompare(b.key),
    )) {
      const target = result.find((r) =>
        fitsBlockedWeekdays(
          group.courseTypeId,
          new Set([...r.blockedWeekdays, ...group.blockedWeekdays]),
          snapshot,
        ),
      );
      if (target) {
        target.memberIds = [...target.memberIds, ...group.memberIds];
        target.classIds = [...new Set([...target.classIds, ...group.classIds])];
        target.blockedWeekdays = [
          ...new Set([...target.blockedWeekdays, ...group.blockedWeekdays]),
        ].sort((a, b) => a - b);
        target.existingFreeSeats += group.existingFreeSeats;
        target.key = [
          target.moduleId,
          target.cohortId,
          target.locationId,
          target.language,
          target.blockedWeekdays.join('+'),
        ].join('|');
        target.notes = [
          ...new Set([
            ...target.notes,
            ...group.notes,
            'Schultag-Gruppen zusammengelegt',
          ]),
        ];
      } else {
        result.push({
          ...group,
          memberIds: [...group.memberIds],
          classIds: [...group.classIds],
          notes: [...group.notes],
        });
      }
    }
    merged.push(...result);
  }
  for (const group of merged) sizeGroup(group, snapshot);
  return merged.sort((a, b) => compareGroups(snapshot, a, b));
}
