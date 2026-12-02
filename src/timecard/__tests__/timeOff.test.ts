import { pickTimeOffType, suggestedTimeOff, timeOffAmounts } from '../timeOff';
import { emptyEntry, type Entry } from '../types';

// Made-up days only (CLAUDE.md §7).
const day = (f: Partial<Entry> = {}): Entry => ({ ...emptyEntry('2030-01-07'), ...f });

describe('time off in fewer taps', () => {
  it('picking a type on an empty day fills a full day', () => {
    expect(pickTimeOffType(day(), 'PTO', 8)).toEqual({ timeOffType: 'PTO', timeOffHours: 8 });
  });

  it('after a short shift, fills the rest of the day', () => {
    const e = day({ start: '08:00', end: '12:00' });
    expect(suggestedTimeOff(e, 8)).toBe(4);
    expect(pickTimeOffType(e, 'PTO', 8).timeOffHours).toBe(4);
    // A full day worked leaves nothing to fill.
    expect(suggestedTimeOff(day({ start: '08:00', end: '17:00' }), 8)).toBe(0);
  });

  it('keeps hours already typed, and clearing the type clears the hours', () => {
    const e = day({ timeOffHours: 2.5 });
    expect(pickTimeOffType(e, 'Floating', 8)).toEqual({
      timeOffType: 'Floating',
      timeOffHours: 2.5,
    });
    expect(pickTimeOffType(day({ timeOffHours: 8, timeOffType: 'PTO' }), '', 8)).toEqual({
      timeOffType: '',
      timeOffHours: 0,
    });
  });

  it('offers a full and a half day of the required hours', () => {
    expect(timeOffAmounts(7.5)).toEqual([
      { label: 'Full day (7.5 h)', hours: 7.5 },
      { label: 'Half day (3.75 h)', hours: 3.75 },
    ]);
  });
});
