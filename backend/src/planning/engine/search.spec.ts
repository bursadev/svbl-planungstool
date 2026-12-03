import { describe, expect, it } from 'vitest';
import { Language } from '../../database/enums.js';
import type { EngineContext } from './check.js';
import { buildSnapshot } from './fixture.js';
import { Ledger } from './ledger.js';
import { mergeScoring, pathTotal, sizeBuffer, weighted } from './scoring.js';
import { searchCourse, type SlotRequest } from './search.js';
import { sizeCourses } from './demand.js';

function ctxOf(snapshot = buildSnapshot()): EngineContext {
  return {
    snapshot,
    ledger: Ledger.fromSnapshot(snapshot),
    today: snapshot.asOf,
  };
}

function request(overrides: Partial<SlotRequest> = {}): SlotRequest {
  return {
    courseId: 'NEW',
    courseTypeId: 'UK-1',
    locationId: 'RUP',
    language: Language.De,
    seats: 10,
    blockedWeekdays: new Set([1]),
    window: { startsOn: '2027-02-01', endsOn: '2027-02-28' },
    notBefore: '2027-02-01',
    groupKey: 'G',
    cohortId: null,
    ...overrides,
  };
}

describe('scoring', () => {
  it('weights the criteria and ignores weight 0', () => {
    expect(
      weighted([
        { weight: 0.4, value: 90 },
        { weight: 0.3, value: 70 },
        { weight: 0.3, value: 83 },
        { weight: 0, value: 0 },
      ]),
    ).toBe(82);
    expect(weighted([])).toBe(0);
  });

  it('keeps the defaults for missing or invalid keys of the setting', () => {
    const config = mergeScoring({
      beamWidth: 99,
      bufferPercent: 10,
      slot: { locationLoad: 1, bogus: 5, groupSpread: 'x' },
    });
    expect(config.beamWidth).toBe(8);
    expect(config.bufferPercent).toBe(10);
    expect(config.slot).toEqual({
      locationLoad: 1,
      groupSpread: 0.3,
      instructorSupply: 0.3,
      earlyInWindow: 0,
    });
    expect(config.levels).toEqual({ slot: 0.4, room: 0.2, instructor: 0.4 });
  });

  it('totals a path over the levels; a path without instructor loses that share', () => {
    const config = mergeScoring(undefined);
    expect(pathTotal(config, { slot: 82, room: 88, instructor: 92 })).toBe(87);
    expect(pathTotal(config, { slot: 100, room: 100, instructor: null })).toBe(
      60,
    );
  });

  it('sizes with a buffer: more courses, the same participants', () => {
    expect(sizeCourses(24, 12, null)).toEqual([12, 12]);
    expect(sizeCourses(24, 12, null, 10)).toEqual([8, 8, 8]);
    expect(sizeBuffer(24, 10)).toBe(27);
  });
});

describe('searchCourse', () => {
  it('finds the best path and explains it', () => {
    const result = searchCourse(request(), ctxOf(), { trace: true });
    expect(result.issue).toBeNull();
    // Tuesday already has a course at the location, so Wednesday scores higher.
    expect(result.best).toMatchObject({ dates: ['2027-02-03'], roomId: 'T1' });
    expect(result.best!.instructorId).not.toBeNull();
    expect(result.best!.total).toBeGreaterThan(0);
    const best = result.tree.filter((n) => n.state === 'best');
    expect(best.map((n) => n.level)).toEqual(['slot', 'room', 'instructor']);
    // Every node below the first level hangs on a node of the tree.
    const ids = new Set(result.tree.map((n) => n.id));
    expect(
      result.tree.every((n) => n.parentId === null || ids.has(n.parentId)),
    ).toBe(true);
  });

  it('keeps only beamWidth branches per level', () => {
    const snapshot = buildSnapshot();
    snapshot.scoring.beamWidth = 1;
    const result = searchCourse(request(), ctxOf(snapshot), { trace: true });
    const followed = (level: string) =>
      result.tree.filter(
        (n) => n.level === level && (n.state === 'best' || n.state === 'beam'),
      ).length;
    expect(followed('slot')).toBe(1);
    expect(followed('room')).toBe(1);
    expect(followed('instructor')).toBe(1);
  });

  it('places the course without an instructor and warns', () => {
    const snapshot = buildSnapshot();
    for (const i of snapshot.instructors.values()) i.languages = [Language.Fr];
    const result = searchCourse(request(), ctxOf(snapshot));
    expect(result.best).toMatchObject({ instructorId: null });
    expect(result.best!.warnings).toEqual([
      'kein freier Ausbilder in dieser Woche',
    ]);
  });

  it('reports why no date exists instead of failing', () => {
    const result = searchCourse(request({ seats: 30 }), ctxOf());
    expect(result.best).toBeNull();
    expect(result.issue).toBe(
      'kein passender Raum am Standort (Theorie, 30 Plätze)',
    );
  });

  it('follows the weights: an early date wins when only earliness counts', () => {
    const snapshot = buildSnapshot();
    snapshot.scoring.slot = {
      locationLoad: 0,
      groupSpread: 0,
      instructorSupply: 0,
      earlyInWindow: 1,
    };
    const result = searchCourse(
      request({ window: { startsOn: '2027-02-08', endsOn: '2027-02-28' } }),
      ctxOf(snapshot),
    );
    expect(result.best!.dates[0]).toBe('2027-02-09');
  });
});
