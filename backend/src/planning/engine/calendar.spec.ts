import { Track } from '../../database/enums.js';
import {
  addDays,
  cohortLabel,
  blockedWeekdaysIn,
  cohortSemester,
  cohortSemestersIn,
  semesterRange,
  formatSchoolYear,
  datesBetween,
  dayPatterns,
  formatDate,
  isoWeek,
  isoWeekday,
  mondayOf,
  mondaysBetween,
  publicHolidays,
  schoolYearStart,
} from './calendar.js';

describe('calendar', () => {
  it('isoWeekday and isoWeek follow ISO 8601', () => {
    expect(isoWeekday('2026-11-13')).toBe(5);
    expect(isoWeekday('2026-11-15')).toBe(7);
    expect(isoWeek('2027-01-01')).toEqual({ year: 2026, week: 53 });
    expect(isoWeek('2026-10-01')).toEqual({ year: 2026, week: 40 });
    expect(mondayOf('2026-11-13')).toBe('2026-11-09');
    expect(mondayOf('2026-11-09')).toBe('2026-11-09');
  });

  it('addDays and datesBetween work across month ends', () => {
    expect(addDays('2027-02-27', 3)).toBe('2027-03-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(datesBetween('2027-02-27', '2027-03-02')).toEqual([
      '2027-02-27',
      '2027-02-28',
      '2027-03-01',
      '2027-03-02',
    ]);
    expect(mondaysBetween('2027-02-03', '2027-02-16')).toEqual([
      '2027-02-01',
      '2027-02-08',
      '2027-02-15',
    ]);
  });

  it('formats dates the Swiss way', () => {
    expect(formatDate('2027-03-04')).toBe('4.3.2027');
    expect(formatDate('2027-03-04', { year: false })).toBe('4.3.');
  });

  it('names school years and Jahrgänge by their school year', () => {
    expect(formatSchoolYear(2026)).toBe('2026/27');
    expect(formatSchoolYear(2099)).toBe('2099/00');
    expect(cohortLabel(Track.Eba, 2027)).toBe('2027/28 EBA');
  });

  it('switches semesters on 1 February and 1 August', () => {
    const c2026 = { startYear: 2026, track: Track.Efz };
    expect(cohortSemester(c2026, '2027-01-31')).toBe(1);
    expect(cohortSemester(c2026, '2027-02-01')).toBe(2);
    expect(cohortSemester(c2026, '2027-07-31')).toBe(2);
    expect(cohortSemester(c2026, '2027-08-01')).toBe(3);
    expect(semesterRange(c2026, 1)).toEqual({
      startsOn: '2026-08-01',
      endsOn: '2027-01-31',
    });
    expect(semesterRange(c2026, 6)).toEqual({
      startsOn: '2029-02-01',
      endsOn: '2029-07-31',
    });
  });

  it('cohortSemestersIn cuts the semesters to the period and stops at the last one', () => {
    expect(
      cohortSemestersIn(
        { startYear: 2026, track: Track.Efz },
        { startsOn: '2026-08-01', endsOn: '2027-07-31' },
      ).map((s) => s.semester),
    ).toEqual([1, 2]);
    // EBA 2025 finishes in July 2027: a window into 2028 only sees semester 4.
    expect(
      cohortSemestersIn(
        { startYear: 2025, track: Track.Eba },
        { startsOn: '2027-03-01', endsOn: '2028-02-29' },
      ),
    ).toEqual([{ semester: 4, startsOn: '2027-03-01', endsOn: '2027-07-31' }]);
    expect(
      cohortSemestersIn(
        { startYear: 2028, track: Track.Efz },
        { startsOn: '2026-08-01', endsOn: '2027-07-31' },
      ),
    ).toEqual([]);
  });

  it('blockedWeekdaysIn picks the school year and falls back to the first', () => {
    const cls = {
      blockedWeekdays: [1],
      blockedWeekdaysByYear: { 2026: [1], 2027: [3, 4] },
    };
    expect(blockedWeekdaysIn(cls, 2027)).toEqual([3, 4]);
    expect(blockedWeekdaysIn(cls, 2030)).toEqual([1]);
    expect(blockedWeekdaysIn({ blockedWeekdays: [2] }, 2027)).toEqual([2]);
  });

  it('cohortSemester counts from the August of the start year', () => {
    expect(schoolYearStart('2026-08-01')).toBe(2026);
    expect(schoolYearStart('2027-02-01')).toBe(2026);
    expect(
      cohortSemester({ startYear: 2024, track: Track.Efz }, '2026-08-01'),
    ).toBe(5);
    expect(
      cohortSemester({ startYear: 2025, track: Track.Efz }, '2027-02-01'),
    ).toBe(4);
    expect(
      cohortSemester({ startYear: 2026, track: Track.Eba }, '2027-02-01'),
    ).toBe(2);
    expect(
      cohortSemester({ startYear: 2025, track: Track.Eba }, '2027-08-01'),
    ).toBeNull();
    expect(
      cohortSemester({ startYear: 2027, track: Track.Efz }, '2027-02-01'),
    ).toBeNull();
  });

  it('publicHolidays knows the moving feasts', () => {
    expect(publicHolidays(2027)).toEqual(
      expect.arrayContaining([
        '2027-01-01',
        '2027-03-26',
        '2027-03-29',
        '2027-05-06',
        '2027-05-17',
        '2027-08-01',
        '2027-12-25',
        '2027-12-26',
      ]),
    );
    expect(publicHolidays(2026)).toContain('2026-04-03');
  });

  it('dayPatterns keeps blocked weekdays, weekends and holidays free', () => {
    const base = {
      weekMonday: '2027-03-22',
      durationDays: 2,
      maySpanWeeks: false,
      holidays: new Set(['2027-03-26']),
    } as const;
    expect(dayPatterns({ ...base, blockedWeekdays: new Set([1]) })).toEqual([
      ['2027-03-23', '2027-03-24'],
      ['2027-03-24', '2027-03-25'],
    ]);
    expect(
      dayPatterns({ ...base, durationDays: 4, blockedWeekdays: new Set() }),
    ).toEqual([['2027-03-22', '2027-03-23', '2027-03-24', '2027-03-25']]);
    expect(
      dayPatterns({ ...base, durationDays: 4, blockedWeekdays: new Set([3]) }),
    ).toEqual([]);
  });

  it('dayPatterns spans weeks only when the type allows it', () => {
    const req = {
      weekMonday: '2027-03-01',
      durationDays: 4,
      blockedWeekdays: new Set<number>(),
      holidays: new Set<string>(),
    } as const;
    expect(
      dayPatterns({ ...req, maySpanWeeks: false }).map((p) => p[0]),
    ).toEqual(['2027-03-01', '2027-03-02']);
    expect(dayPatterns({ ...req, maySpanWeeks: true }).at(-1)).toEqual([
      '2027-03-05',
      '2027-03-08',
      '2027-03-09',
      '2027-03-10',
    ]);
  });

  it('dayPatterns respects notBefore', () => {
    expect(
      dayPatterns({
        weekMonday: '2027-03-01',
        durationDays: 1,
        maySpanWeeks: false,
        blockedWeekdays: new Set(),
        holidays: new Set(),
        notBefore: '2027-03-04',
      }),
    ).toEqual([['2027-03-04'], ['2027-03-05']]);
  });
});
