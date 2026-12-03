import type { EngineContext } from './check.js';
import { deviceCheck } from './devices.js';
import { buildSnapshot } from './fixture.js';
import { Ledger } from './ledger.js';
import type { PlanningSnapshot } from './types.js';

function ctxOf(snapshot: PlanningSnapshot = buildSnapshot()): EngineContext {
  return {
    snapshot,
    ledger: Ledger.fromSnapshot(snapshot),
    today: snapshot.asOf,
  };
}

describe('deviceCheck', () => {
  const course = (dates: string[]) => ({
    courseTypeId: 'UK-2',
    locationId: 'RUP',
    dates,
  });

  it('subtracts reservations from the Geräte at the location', () => {
    const ctx = ctxOf();
    expect(deviceCheck(course(['2027-03-08', '2027-03-09']), ctx)).toEqual([
      {
        deviceTypeId: 'forklift',
        name: 'Stapler',
        needed: 2,
        total: 2,
        reserved: 0,
        free: 2,
        ok: true,
      },
    ]);
    expect(
      deviceCheck({ ...course(['2027-03-08']), locationId: 'MAR' }, ctx)[0],
    ).toMatchObject({ total: 0, free: 0, ok: false });
    ctx.ledger.bookCourse({
      id: 'P1',
      courseTypeId: 'UK-2',
      days: [{ heldOn: '2027-03-09', locationId: 'RUP', roomId: 'H1' }],
      instructorIds: [],
      apprenticeIds: [],
    });
    expect(
      deviceCheck(course(['2027-03-08', '2027-03-09']), ctx)[0],
    ).toMatchObject({ reserved: 2, free: 0, ok: false });
  });

  it('returns nothing for course types without devices', () => {
    expect(
      deviceCheck(
        { courseTypeId: 'UK-1', locationId: 'RUP', dates: ['2027-03-01'] },
        ctxOf(),
      ),
    ).toEqual([]);
  });
});
