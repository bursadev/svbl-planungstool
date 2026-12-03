import type { EngineContext } from './check.js';
import {
  searchCourse,
  slotReasons,
  weekdayNames,
  type SearchOptions,
  type SlotRequest,
} from './search.js';
import type { IsoDate } from './types.js';

export type { SlotRequest } from './search.js';

export interface Slot {
  dates: IsoDate[];
  roomId: string | null;
  /** The date's weighted score, 0–100 (`scoring.ts`). */
  score: number;
  reasons: string[];
}

export interface SlotSearch {
  /** Best first; ties by first date, then room. */
  slots: Slot[];
  rejected: { weekMonday: IsoDate; reason: string }[];
}

export type SlotOptions = Omit<SearchOptions, 'trace'>;

/**
 * Every date of the course inside its window with the best-fitting free room, best first: the
 * first two levels of `searchCourse` as a flat list. The fix options use it to offer other weeks;
 * weeks without a slot come back with the most frequent rejection reason.
 */
export function feasibleSlots(
  req: SlotRequest,
  ctx: EngineContext,
  opts: SlotOptions = {},
): SlotSearch {
  const search = searchCourse(req, ctx, opts);
  return {
    slots: search.slots.map((slot) => ({
      dates: slot.dates,
      roomId: slot.rooms[0]?.room.id ?? null,
      score: slot.score,
      reasons: [
        ...slotReasons(slot.parts),
        ...(req.blockedWeekdays.size
          ? [`Schultag ${weekdayNames(req.blockedWeekdays)} ausgespart`]
          : []),
        ...(slot.rooms[0]
          ? [`Raum ${slot.rooms[0].room.name} reserviert`]
          : []),
      ],
    })),
    rejected: search.rejected,
  };
}
