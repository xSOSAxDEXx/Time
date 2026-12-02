import { clockOutDate } from '../clock';
import { emptyEntry, type Entries } from '../types';

// Made-up days only (CLAUDE.md §7).
const open = (date: string, start: string): Entries => ({
  [date]: { ...emptyEntry(date), start },
});
const at = (h: number, m = 0) => new Date(2030, 0, 9, h, m);

describe('which day clock out closes', () => {
  it('is yesterday while its overnight shift could still be going', () => {
    expect(clockOutDate(open('2030-01-08', '22:00'), '2030-01-09', at(6))).toBe('2030-01-08');
    // 16 hours after an 8 AM start: still yesterday's at midnight...
    expect(clockOutDate(open('2030-01-08', '08:00'), '2030-01-09', at(0))).toBe('2030-01-08');
  });

  it('is today once yesterday is past 16 hours (a missed clock out)', () => {
    expect(clockOutDate(open('2030-01-08', '08:00'), '2030-01-09', at(0, 1))).toBe('2030-01-09');
    expect(clockOutDate(open('2030-01-08', '08:00'), '2030-01-09', at(7, 53))).toBe('2030-01-09');
  });

  it('is today when today has started, or yesterday is closed', () => {
    expect(
      clockOutDate(
        { ...open('2030-01-08', '22:00'), ...open('2030-01-09', '07:00') },
        '2030-01-09',
        at(8),
      ),
    ).toBe('2030-01-09');
    expect(clockOutDate({}, '2030-01-09', at(8))).toBe('2030-01-09');
  });
});
