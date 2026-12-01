import { emptyEntry, type Entries } from '@/timecard/types';

import { fridayClockOut, nextSummaryPlan } from '../summaryPlan';

// Made-up days only (CLAUDE.md §7). Jan 7 2030 is a Monday; Jan 11 a Friday.
const at = (d: number, h: number, m = 0) => new Date(2030, 0, d, h, m);
const worked = (date: string, end = ''): Entries => ({
  [date]: { ...emptyEntry(date), start: '08:00', end },
});

describe('when the weekly summary comes', () => {
  it('is 6 PM this Friday until then', () => {
    expect(nextSummaryPlan({}, at(7, 9))).toEqual({ monday: '2030-01-07', fireAt: at(11, 18) });
    expect(nextSummaryPlan(worked('2030-01-11'), at(11, 17, 59)).fireAt).toEqual(at(11, 18));
  });

  it('moves to next Friday once it has come, or you clocked out on Friday', () => {
    const next = { monday: '2030-01-14', fireAt: at(18, 18) };
    expect(nextSummaryPlan({}, at(11, 18))).toEqual(next);
    expect(nextSummaryPlan({}, at(12, 10))).toEqual(next);
    expect(nextSummaryPlan(worked('2030-01-11', '15:30'), at(11, 15, 31))).toEqual(next);
  });

  it('is sent now when you clock out on Friday before 6 PM', () => {
    const before = worked('2030-01-11');
    const after = worked('2030-01-11', '15:30');
    expect(fridayClockOut(before, after, at(11, 15, 30))).toBe('2030-01-07');
    // Not another day, not after 6 PM, not when the end was already set.
    expect(
      fridayClockOut(worked('2030-01-10'), worked('2030-01-10', '15:30'), at(10, 15, 30)),
    ).toBeNull();
    expect(fridayClockOut(before, after, at(11, 18, 30))).toBeNull();
    expect(fridayClockOut(after, worked('2030-01-11', '15:45'), at(11, 15, 45))).toBeNull();
  });
});
