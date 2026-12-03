import { Language, RoomPurpose } from '../../database/enums.js';
import {
  dayPatterns,
  formatDate,
  isoWeek,
  mondayOf,
  mondaysBetween,
} from './calendar.js';
import { rankCandidates, type Candidate, type EngineContext } from './check.js';
import { deviceCheck } from './devices.js';
import {
  earlyInWindowPart,
  groupSpreadPart,
  instructorPart,
  instructorSupplyPart,
  locationLoadPart,
  pathTotal,
  roomFitPart,
  weighted,
  type ScorePart,
  type ScoringConfig,
} from './scoring.js';
import type { IsoDate, SnapshotRoom } from './types.js';

/** One course to place: what it needs and where it may go. */
export interface SlotRequest {
  courseId: string;
  courseTypeId: string;
  locationId: string;
  language: Language;
  seats: number;
  blockedWeekdays: ReadonlySet<number>;
  window: { startsOn: IsoDate; endsOn: IsoDate };
  /** Earliest first day (today plus lead time, or the week after the current one). */
  notBefore: IsoDate;
  /** The demand group; dates close to the group's other courses score lower. */
  groupKey: string;
  cohortId: string | null;
}

export interface SearchOptions {
  ignoreDevices?: boolean;
  /** Mondays to search instead of the window's weeks (fix options use it). */
  weeks?: IsoDate[];
  /** Mondays the demand group already has a course in. */
  groupWeeks?: ReadonlySet<IsoDate>;
  /** Overrides the course type's duration (the split option plans two shorter parts). */
  durationDays?: number;
  /** Also return the tree with the dropped and cut branches, for the planner to read. */
  trace?: boolean;
}

/** A date that passed the hard rules, with the rooms free on all its days (best fit first). */
export interface ScoredSlot {
  dates: IsoDate[];
  rooms: { room: SnapshotRoom; score: number; parts: ScorePart[] }[];
  score: number;
  parts: ScorePart[];
  /** The instructors who could teach on these days; only looked up for the best dates. */
  instructors: Candidate[] | null;
}

export type SearchLevel = 'slot' | 'room' | 'instructor';

/** `best`: on the chosen path. `beam`: kept and followed. `dropped`: scored, but not among the best k. `pruned`: a hard rule cut it. */
export type SearchNodeState = 'best' | 'beam' | 'dropped' | 'pruned';

export interface SearchTreeNode {
  id: string;
  parentId: string | null;
  level: SearchLevel;
  title: string;
  subtitle: string;
  /** Score of this candidate on its level; null for a cut branch. */
  score: number | null;
  /** Total of the path, on the last level only. */
  total: number | null;
  state: SearchNodeState;
  /** The hard rule that cut the branch. */
  reason: string | null;
  parts: ScorePart[];
}

export interface SearchBest {
  dates: IsoDate[];
  roomId: string;
  /** The instructor the path ends in; null when nobody can teach on these days. */
  instructorId: string | null;
  total: number;
  scores: { slot: number; room: number; instructor: number | null };
  parts: (ScorePart & { level: SearchLevel })[];
  /** «Raum T1 reserviert», «Schultag Mo ausgespart». */
  reasons: string[];
  /** Soft problems of the chosen path («kein freier Ausbilder in dieser Woche»). */
  warnings: string[];
}

export interface SearchResult {
  best: SearchBest | null;
  /** Every feasible date, best first; ties by first day. */
  slots: ScoredSlot[];
  rejected: { weekMonday: IsoDate; reason: string }[];
  /** Why no path exists; null when `best` is set. */
  issue: string | null;
  tree: SearchTreeNode[];
  config: ScoringConfig;
}

const WEEKDAY_SHORT = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
/** Instructor supply is looked up for the best dates only; a run would otherwise check every instructor per week. */
const SUPPLY_CHECKED = 8;
/** Branches of the tree shown besides the beam, per level. */
const TRACE_EXTRA = 3;

export function weekdayNames(blocked: ReadonlySet<number>): string {
  return [...blocked]
    .sort((a, b) => a - b)
    .map((d) => WEEKDAY_SHORT[d])
    .join(', ');
}

export function mostFrequent(reasons: string[], fallback: string): string {
  const counts = new Map<string, number>();
  for (const r of reasons) counts.set(r, (counts.get(r) ?? 0) + 1);
  return (
    [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    )[0]?.[0] ?? fallback
  );
}

function roomOrder(a: SnapshotRoom, b: SnapshotRoom): number {
  const ca = a.capacity ?? Number.MAX_SAFE_INTEGER;
  const cb = b.capacity ?? Number.MAX_SAFE_INTEGER;
  return ca - cb || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

function slotOrder(a: ScoredSlot, b: ScoredSlot): number {
  return (
    b.score - a.score ||
    a.dates[0].localeCompare(b.dates[0]) ||
    (a.rooms[0]?.room.id ?? '').localeCompare(b.rooms[0]?.room.id ?? '')
  );
}

/** The criteria worth telling: what cost points, and the instructor supply either way. */
export function slotReasons(parts: ScorePart[]): string[] {
  return parts
    .filter((p) => p.value < 100 || p.key === 'instructorSupply')
    .map((p) => p.text);
}

function dateLabel(dates: IsoDate[]): string {
  const first = dates[0];
  const last = dates[dates.length - 1];
  return first === last
    ? formatDate(first)
    : `${formatDate(first, { year: false })}–${formatDate(last)}`;
}

/**
 * The search for one course, level by level: dates (week and day pattern), then room, then
 * instructor. Hard rules cut a branch; what passes is scored with the weighted criteria of
 * `planning.scoring`, and only the best `beamWidth` branches of a level are followed (beam
 * search). The best path by the weighted total of the levels wins. The instructor level is a look
 * ahead: scheduling books date and room only, staffing decides the instructor later with the
 * whole plan in view. The ledger must not hold the course itself.
 */
export function searchCourse(
  req: SlotRequest,
  ctx: EngineContext,
  opts: SearchOptions = {},
): SearchResult {
  const { snapshot, ledger } = ctx;
  const config = snapshot.scoring;
  const beam = Math.max(1, config.beamWidth);
  const type = snapshot.courseTypes.get(req.courseTypeId);
  const location = snapshot.locations.get(req.locationId);
  const weeks =
    opts.weeks ?? mondaysBetween(req.window.startsOn, req.window.endsOn);
  const tree: SearchTreeNode[] = [];
  const none = (reason: string): SearchResult => ({
    best: null,
    slots: [],
    rejected: weeks.map((weekMonday) => ({ weekMonday, reason })),
    issue: reason,
    tree,
    config,
  });
  if (!type || !location) return none('Kurstyp oder Standort unbekannt');

  const durationDays = opts.durationDays ?? type.durationDays;
  const needsPractice = type.requiredDevices.length > 0;
  const purpose = needsPractice ? RoomPurpose.Practice : RoomPurpose.Theory;
  const purposeLabel = needsPractice ? 'Praxis' : 'Theorie';
  const locationRooms = [...snapshot.rooms.values()].filter(
    (r) => r.locationId === req.locationId && r.active,
  );
  const fitting = locationRooms
    .filter((r) => r.purposes.includes(purpose))
    .sort(roomOrder);
  const rooms = fitting.filter(
    (r) => r.capacity === null || r.capacity >= req.seats,
  );
  if (rooms.length === 0) {
    return none(
      `kein passender Raum am Standort (${purposeLabel}, ${req.seats} Plätze)`,
    );
  }

  const windowDays = Math.max(
    1,
    (Date.parse(req.window.endsOn) - Date.parse(req.window.startsOn)) / 864e5,
  );
  const groupWeeks = [...(opts.groupWeeks ?? [])];
  const slotParts = (dates: IsoDate[], supply: number | null): ScorePart[] => {
    const load = Math.max(
      ...dates.map((d) => ledger.locationLoad(req.locationId, d)),
    );
    const monday = mondayOf(dates[0]);
    const nearest = groupWeeks.length
      ? Math.min(
          ...groupWeeks.map((w) =>
            Math.round(
              Math.abs(Date.parse(w) - Date.parse(monday)) / (7 * 864e5),
            ),
          ),
        )
      : null;
    const position =
      (Date.parse(dates[0]) - Date.parse(req.window.startsOn)) / windowDays;
    return [
      locationLoadPart(config.slot.locationLoad, load, locationRooms.length),
      groupSpreadPart(config.slot.groupSpread, nearest),
      ...(supply === null
        ? []
        : [instructorSupplyPart(config.slot.instructorSupply, supply)]),
      earlyInWindowPart(config.slot.earlyInWindow, position),
    ].filter((p) => p.weight > 0);
  };
  const candidatesFor = (dates: IsoDate[]): Candidate[] =>
    rankCandidates(
      {
        id: req.courseId,
        courseTypeId: req.courseTypeId,
        locationId: req.locationId,
        language: req.language,
        cohortId: req.cohortId,
        dates,
      },
      ctx,
    );

  // Level «Termin»: every day pattern of every week that passes the hard rules.
  const slots: ScoredSlot[] = [];
  const rejected: SearchResult['rejected'] = [];
  const cut: { dates: IsoDate[]; reason: string }[] = [];
  for (const weekMonday of weeks) {
    const patterns = dayPatterns({
      weekMonday,
      durationDays,
      maySpanWeeks: type.maySpanWeeks,
      blockedWeekdays: req.blockedWeekdays,
      holidays: snapshot.holidays,
      notBefore: req.notBefore,
    }).filter(
      (dates) =>
        dates[0] >= req.window.startsOn &&
        dates[dates.length - 1] <= req.window.endsOn,
    );
    if (patterns.length === 0) {
      rejected.push({
        weekMonday,
        reason: req.blockedWeekdays.size
          ? `Schultag ${weekdayNames(req.blockedWeekdays)} lässt keinen Block von ${durationDays} Tagen zu`
          : `kein Block von ${durationDays} Tagen in dieser Woche (Feiertag, Fensterende oder Startdatum)`,
      });
      continue;
    }
    const weekReasons: string[] = [];
    let found = 0;
    for (const dates of patterns) {
      const free = rooms.filter((r) =>
        dates.every((d) => ledger.roomBusyOn(r.id, d) === null),
      );
      if (free.length === 0) {
        const reason = `kein freier Raum für ${purposeLabel}`;
        weekReasons.push(reason);
        cut.push({ dates, reason });
        continue;
      }
      if (!opts.ignoreDevices && needsPractice) {
        const missing = deviceCheck(
          { courseTypeId: req.courseTypeId, locationId: req.locationId, dates },
          ctx,
        ).filter((item) => !item.ok);
        if (missing.length) {
          const reason = `Geräte fehlen: ${missing.map((m) => `${m.needed - Math.max(0, m.free)} × ${m.name}`).join(', ')}`;
          weekReasons.push(reason);
          cut.push({ dates, reason });
          continue;
        }
      }
      const parts = slotParts(dates, null);
      slots.push({
        dates,
        rooms: free.map((room) => {
          const roomParts = [
            roomFitPart(config.room.fit, req.seats, room.capacity),
          ];
          return { room, parts: roomParts, score: weighted(roomParts) };
        }),
        parts,
        score: weighted(parts),
        instructors: null,
      });
      found++;
    }
    if (found === 0) {
      rejected.push({
        weekMonday,
        reason: mostFrequent(weekReasons, 'kein Termin'),
      });
    }
  }
  slots.sort(slotOrder);
  // The look ahead to the instructors, for the best dates only; then the final order.
  if (config.slot.instructorSupply > 0) {
    for (const slot of slots.slice(0, Math.max(SUPPLY_CHECKED, beam))) {
      slot.instructors = candidatesFor(slot.dates);
      slot.parts = slotParts(slot.dates, slot.instructors.length);
      slot.score = weighted(slot.parts);
    }
    slots.sort(slotOrder);
  }
  if (slots.length === 0) {
    return {
      best: null,
      slots,
      rejected,
      issue: mostFrequent(
        rejected.map((r) => r.reason),
        'kein Termin im Zeitfenster',
      ),
      tree,
      config,
    };
  }

  // Level «Raum»: the rooms of the best dates; the best k (date, room) pairs go on.
  const kept = slots.slice(0, beam);
  const pairs = kept
    .flatMap((slot) =>
      slot.rooms.map((r) => ({
        slot,
        room: r,
        partial: weighted([
          { weight: config.levels.slot, value: slot.score },
          { weight: config.levels.room, value: r.score },
        ]),
      })),
    )
    .sort(
      (a, b) =>
        b.partial - a.partial ||
        a.slot.dates[0].localeCompare(b.slot.dates[0]) ||
        roomOrder(a.room.room, b.room.room),
    );
  const keptPairs = pairs.slice(0, beam);

  // Level «Ausbilder»: the best instructors of each pair close the path.
  const paths = keptPairs
    .flatMap((pair) => {
      pair.slot.instructors ??= candidatesFor(pair.slot.dates);
      const options: (Candidate | null)[] = pair.slot.instructors.length
        ? pair.slot.instructors.slice(0, beam)
        : [null];
      return options.map((candidate) => {
        const score = candidate
          ? weighted([instructorPart(1, candidate.result.score)])
          : null;
        return {
          ...pair,
          candidate,
          instructorScore: score,
          total: pathTotal(config, {
            slot: pair.slot.score,
            room: pair.room.score,
            instructor: score,
          }),
        };
      });
    })
    .sort(
      (a, b) =>
        b.total - a.total ||
        a.slot.dates[0].localeCompare(b.slot.dates[0]) ||
        roomOrder(a.room.room, b.room.room) ||
        (a.candidate?.instructor.id ?? '').localeCompare(
          b.candidate?.instructor.id ?? '',
        ),
    );
  const top = paths[0];
  const reasons = [
    ...slotReasons(top.slot.parts),
    ...(req.blockedWeekdays.size
      ? [`Schultag ${weekdayNames(req.blockedWeekdays)} ausgespart`]
      : []),
    `Raum ${top.room.room.name} reserviert`,
  ];
  const best: SearchBest = {
    dates: top.slot.dates,
    roomId: top.room.room.id,
    instructorId: top.candidate?.instructor.id ?? null,
    total: top.total,
    scores: {
      slot: top.slot.score,
      room: top.room.score,
      instructor: top.instructorScore,
    },
    parts: [
      ...top.slot.parts.map((p) => ({ ...p, level: 'slot' as const })),
      ...top.room.parts.map((p) => ({ ...p, level: 'room' as const })),
      ...(top.candidate
        ? [
            {
              ...instructorPart(1, top.candidate.result.score),
              level: 'instructor' as const,
            },
          ]
        : []),
    ],
    reasons,
    warnings: top.candidate ? [] : ['kein freier Ausbilder in dieser Woche'],
  };

  if (opts.trace) {
    const slotId = (s: ScoredSlot) => `slot:${s.dates.join(',')}`;
    const week = (dates: IsoDate[]) => `KW ${isoWeek(dates[0]).week}`;
    for (const [index, slot] of slots.slice(0, beam + TRACE_EXTRA).entries()) {
      tree.push({
        id: slotId(slot),
        parentId: null,
        level: 'slot',
        title: week(slot.dates),
        subtitle: dateLabel(slot.dates),
        score: slot.score,
        total: null,
        state: slot === top.slot ? 'best' : index < beam ? 'beam' : 'dropped',
        reason: null,
        parts: slot.parts,
      });
    }
    const seen = new Set<string>();
    for (const c of cut) {
      if (seen.has(c.reason) || seen.size >= TRACE_EXTRA) continue;
      seen.add(c.reason);
      tree.push({
        id: `slot:${c.dates.join(',')}`,
        parentId: null,
        level: 'slot',
        title: week(c.dates),
        subtitle: dateLabel(c.dates),
        score: null,
        total: null,
        state: 'pruned',
        reason: c.reason,
        parts: [],
      });
    }
    for (const r of rejected) {
      if (seen.has(r.reason) || seen.size >= TRACE_EXTRA) continue;
      seen.add(r.reason);
      tree.push({
        id: `slot:${r.weekMonday}`,
        parentId: null,
        level: 'slot',
        title: `KW ${isoWeek(r.weekMonday).week}`,
        subtitle: `Woche vom ${formatDate(r.weekMonday)}`,
        score: null,
        total: null,
        state: 'pruned',
        reason: r.reason,
        parts: [],
      });
    }
    const pairId = (s: ScoredSlot, room: SnapshotRoom) =>
      `room:${s.dates[0]}:${room.id}`;
    for (const slot of kept) {
      for (const r of slot.rooms.slice(0, beam + TRACE_EXTRA)) {
        const isKept = keptPairs.some((p) => p.slot === slot && p.room === r);
        tree.push({
          id: pairId(slot, r.room),
          parentId: slotId(slot),
          level: 'room',
          title: r.room.name,
          subtitle: r.parts[0]?.text ?? '',
          score: r.score,
          total: null,
          state:
            slot === top.slot && r === top.room
              ? 'best'
              : isKept
                ? 'beam'
                : 'dropped',
          reason: null,
          parts: r.parts,
        });
      }
      const free = new Set(slot.rooms.map((r) => r.room.id));
      for (const room of fitting
        .filter((r) => !free.has(r.id))
        .slice(0, TRACE_EXTRA)) {
        const tooSmall = room.capacity !== null && room.capacity < req.seats;
        tree.push({
          id: pairId(slot, room),
          parentId: slotId(slot),
          level: 'room',
          title: room.name,
          subtitle: '',
          score: null,
          total: null,
          state: 'pruned',
          reason: tooSmall
            ? `nur ${room.capacity} Plätze`
            : 'an diesen Tagen belegt',
          parts: [],
        });
      }
    }
    for (const pair of keptPairs) {
      const parentId = pairId(pair.slot, pair.room.room);
      const all = rankCandidates(
        {
          id: req.courseId,
          courseTypeId: req.courseTypeId,
          locationId: req.locationId,
          language: req.language,
          cohortId: req.cohortId,
          dates: pair.slot.dates,
        },
        ctx,
        { includeInfeasible: true },
      );
      const feasible = all.filter((c) => c.result.ok).slice(0, beam + 1);
      const infeasible = all.filter((c) => !c.result.ok).slice(0, 2);
      for (const [index, c] of feasible.entries()) {
        const score = weighted([instructorPart(1, c.result.score)]);
        tree.push({
          id: `instructor:${pair.slot.dates[0]}:${pair.room.room.id}:${c.instructor.id}`,
          parentId,
          level: 'instructor',
          title: `${c.instructor.firstName} ${c.instructor.lastName}`,
          subtitle:
            c.result.soft
              .slice(0, 2)
              .map((s) => s.text)
              .join(' · ') || 'keine Abzüge',
          score,
          total: pathTotal(config, {
            slot: pair.slot.score,
            room: pair.room.score,
            instructor: score,
          }),
          state:
            pair.slot === top.slot &&
            pair.room === top.room &&
            c.instructor.id === best.instructorId
              ? 'best'
              : index < beam
                ? 'beam'
                : 'dropped',
          reason: null,
          parts: [instructorPart(config.levels.instructor, c.result.score)],
        });
      }
      for (const c of infeasible) {
        tree.push({
          id: `instructor:${pair.slot.dates[0]}:${pair.room.room.id}:${c.instructor.id}`,
          parentId,
          level: 'instructor',
          title: `${c.instructor.firstName} ${c.instructor.lastName}`,
          subtitle: '',
          score: null,
          total: null,
          state: 'pruned',
          reason:
            c.result.hard.find((h) => !h.ok)?.reason ?? 'harte Regel verletzt',
          parts: [],
        });
      }
    }
  }

  return { best, slots, rejected, issue: null, tree, config };
}
