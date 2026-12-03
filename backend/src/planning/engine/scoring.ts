/**
 * The scoring function of the planning search: every candidate of a level (date, room,
 * instructor) gets `Σ weight × criterion`, each criterion a value from 0 to 100. Hard rules
 * (school day, capacity, devices, qualification, absence) give no points: they cut the branch
 * before it is scored. The weights, the beam width and the buffer live in the setting
 * `planning.scoring`, so the planner tunes them without a deploy; `DEFAULT_SCORING` is what an
 * empty setting means.
 */

/** One weighted criterion of a candidate, as the planner reads it in the search tree. */
export interface ScorePart {
  key: string;
  label: string;
  /** Share of the level's score (not normalised). */
  weight: number;
  /** 0–100. */
  value: number;
  /** Why the value is what it is («2 von 6 Räumen belegt»). */
  text: string;
}

export interface ScoringConfig {
  /** Branches kept per level of the search; 1 is greedy. */
  beamWidth: number;
  /** Seats planned on top of the participants when the number of courses is sized, in percent. */
  bufferPercent: number;
  /** Share of each level in the total score of a path. */
  levels: { slot: number; room: number; instructor: number };
  /** Criteria of a date (level 2 of the tree). */
  slot: {
    /** Few other courses at the location on these days. */
    locationLoad: number;
    /** Distance to the other courses of the same group. */
    groupSpread: number;
    /** Instructors that could teach on these days (a look ahead to the last level). */
    instructorSupply: number;
    /** Early in the module's window. */
    earlyInWindow: number;
  };
  /** Criteria of a room (level 3 of the tree). */
  room: {
    /** The room is about as large as the course. */
    fit: number;
  };
}

export const DEFAULT_SCORING: ScoringConfig = {
  beamWidth: 3,
  bufferPercent: 0,
  levels: { slot: 0.4, room: 0.2, instructor: 0.4 },
  slot: {
    locationLoad: 0.4,
    groupSpread: 0.3,
    instructorSupply: 0.3,
    earlyInWindow: 0,
  },
  room: { fit: 1 },
};

/** German names of the criteria, for the tree and the settings dialog. */
export const SCORING_LABELS: Record<string, string> = {
  locationLoad: 'Standort wenig ausgelastet',
  groupSpread: 'Abstand zu anderen Kursen der Gruppe',
  instructorSupply: 'Ausbilder verfügbar',
  earlyInWindow: 'Früh im Zeitfenster',
  fit: 'Raumgrösse passt',
  instructor: 'Ausbilder passt',
};

function numberOr(
  value: unknown,
  fallback: number,
  min = 0,
  max = 1000,
): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function mergeGroup<T extends Record<string, number>>(
  defaults: T,
  value: unknown,
): T {
  const out: Record<string, number> = { ...defaults };
  if (value && typeof value === 'object') {
    for (const key of Object.keys(defaults)) {
      out[key] = numberOr(
        (value as Record<string, unknown>)[key],
        defaults[key],
      );
    }
  }
  return out as T;
}

/** `DEFAULT_SCORING` with the valid keys of the setting's object on top; anything else is ignored. */
export function mergeScoring(value: unknown): ScoringConfig {
  const v = (value && typeof value === 'object' ? value : {}) as Record<
    string,
    unknown
  >;
  return {
    beamWidth: Math.round(
      numberOr(v.beamWidth, DEFAULT_SCORING.beamWidth, 1, 8),
    ),
    bufferPercent: numberOr(
      v.bufferPercent,
      DEFAULT_SCORING.bufferPercent,
      0,
      50,
    ),
    levels: mergeGroup(DEFAULT_SCORING.levels, v.levels),
    slot: mergeGroup(DEFAULT_SCORING.slot, v.slot),
    room: mergeGroup(DEFAULT_SCORING.room, v.room),
  };
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/** `Σ weight × value / Σ weight`, rounded; parts with weight 0 do not count. 0 without parts. */
export function weighted(parts: Pick<ScorePart, 'weight' | 'value'>[]): number {
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.weight), 0);
  if (total === 0) return 0;
  return Math.round(
    parts.reduce((sum, p) => sum + Math.max(0, p.weight) * clamp(p.value), 0) /
      total,
  );
}

function part(
  key: string,
  weight: number,
  value: number,
  text: string,
): ScorePart {
  return {
    key,
    label: SCORING_LABELS[key] ?? key,
    weight,
    value: Math.round(clamp(value)),
    text,
  };
}

/** 100 for an empty location, 0 when every room has a course on the busiest of the days. */
export function locationLoadPart(
  weight: number,
  load: number,
  rooms: number,
): ScorePart {
  const capacity = Math.max(1, rooms);
  return part(
    'locationLoad',
    weight,
    100 * (1 - Math.min(load, capacity) / capacity),
    load === 0
      ? 'keine anderen Kurse am Standort'
      : `${load} ${load === 1 ? 'Kurs' : 'Kurse'} am Standort am selben Tag (${rooms} Räume)`,
  );
}

/** 100 when the group has no course within three weeks, 0 in a week it already uses. */
export function groupSpreadPart(
  weight: number,
  weeksToNearest: number | null,
): ScorePart {
  if (weeksToNearest === null) {
    return part('groupSpread', weight, 100, 'erster Kurs der Gruppe');
  }
  const value = [0, 50, 75][weeksToNearest] ?? 100;
  return part(
    'groupSpread',
    weight,
    value,
    weeksToNearest === 0
      ? 'Gruppe hat in dieser Woche schon einen Kurs'
      : `${weeksToNearest} ${weeksToNearest === 1 ? 'Woche' : 'Wochen'} Abstand zum nächsten Kurs der Gruppe`,
  );
}

/** 0 without an instructor who could teach, 100 from three on. */
export function instructorSupplyPart(
  weight: number,
  supply: number,
): ScorePart {
  const value = [0, 60, 80][supply] ?? 100;
  return part(
    'instructorSupply',
    weight,
    value,
    supply === 0
      ? 'kein freier Ausbilder in dieser Woche'
      : `${supply} freie Ausbilder`,
  );
}

/** 100 on the first day of the window, 0 on the last. */
export function earlyInWindowPart(weight: number, position: number): ScorePart {
  return part(
    'earlyInWindow',
    weight,
    100 * (1 - Math.min(1, Math.max(0, position))),
    position < 0.34
      ? 'früh im Zeitfenster'
      : position < 0.67
        ? 'Mitte des Zeitfensters'
        : 'spät im Zeitfenster',
  );
}

/** Seats per place of the room; a room without a stated capacity counts as a middling fit. */
export function roomFitPart(
  weight: number,
  seats: number,
  capacity: number | null,
): ScorePart {
  if (capacity === null) {
    return part('fit', weight, 70, 'Raum ohne Platzzahl');
  }
  const ratio = seats / Math.max(1, capacity);
  return part(
    'fit',
    weight,
    100 * Math.min(1, ratio),
    `${capacity} Plätze für ${seats} Lernende${ratio < 0.6 ? ', halb leer' : ''}`,
  );
}

/** The instructor check's score (base plus soft deltas), cut to 0–100. */
export function instructorPart(weight: number, score: number): ScorePart {
  return part(
    'instructor',
    weight,
    score,
    `Eignung ${Math.round(clamp(score))}`,
  );
}

/** Total of a path over the levels that have a score; a level without one (no instructor yet) counts as 0. */
export function pathTotal(
  config: ScoringConfig,
  scores: { slot: number; room: number; instructor: number | null },
): number {
  return weighted([
    { weight: config.levels.slot, value: scores.slot },
    { weight: config.levels.room, value: scores.room },
    { weight: config.levels.instructor, value: scores.instructor ?? 0 },
  ]);
}

/** Participants plus the buffer, rounded up: the seats the courses of a group should offer together. */
export function sizeBuffer(
  participants: number,
  bufferPercent: number,
): number {
  return Math.ceil(participants * (1 + Math.max(0, bufferPercent) / 100));
}
