import { DEFAULT_DRIVING } from '@/store/settings';

import { emptyEntry, type Entries, type Entry } from '../types';
import { buildWeekSummary, looksLikeEmail } from '../weekSummary';

// Made-up days, places and people only (CLAUDE.md §7).
const day = (date: string, f: Partial<Entry> = {}): Entry => ({ ...emptyEntry(date), ...f });
const of = (...days: Entry[]): Entries => Object.fromEntries(days.map((d) => [d.date, d]));
const driving = {
  ...DEFAULT_DRIVING,
  commuteMiles: 20,
  routes: [{ from: 'Main office', to: 'Yard', miles: 12 }],
};

describe('weekly summary email', () => {
  const entries = of(
    day('2030-01-07', {
      start: '07:52',
      end: '16:31',
      clockInPlace: 'Main office',
      clockOutPlace: 'Main office',
      breakHours: 24 / 60,
      breaks: [{ start: '11:30', end: '11:54' }],
      comment: 'Made-up note\nover two lines',
    }),
    day('2030-01-08', {
      start: '08:00',
      end: '16:30',
      clockInPlace: 'Main office',
      clockOutPlace: 'Yard',
      breakHours: 0.5,
      trips: [
        { from: 'Main office', to: 'Yard' },
        { from: 'Yard', to: 'Depot' },
      ],
    }),
    day('2030-01-09', { timeOffHours: 8, timeOffType: 'PTO' }),
    day('2030-01-10', { start: '09:00', location: 'Client site', remoteHours: 1.5 }),
    day('2030-01-12', { remoteHours: 2, comment: 'Weekend catch-up' }),
  );
  const { subject, body } = buildWeekSummary(entries, '2030-01-09', driving, 'Sam Example');
  const lines = body.split('\n');

  it('has the week and its hours in the subject', () => {
    expect(subject).toBe("Punch'd: week of Jan 7 – 13, 2030 — 27.75 hours");
    expect(lines.slice(0, 5)).toEqual([
      "Sam Example's week of Jan 7 – 13, 2030",
      '',
      'Hours worked: 27.75 (4 days)',
      'Includes time off: 8.00 hours',
      'Miles: 72 mi (drives 12 mi, commute 60 mi over 3 days)',
    ]);
    expect(lines[5]).toBe('  1 drive has no miles yet (no route saved).');
  });

  it('says where, when and how long for each day, with breaks, drives and comments', () => {
    expect(body).toContain(
      [
        'Monday, Jan 7 — 8.25 hours',
        '  Where: Main office',
        '  When: 7:52 AM – 4:31 PM',
        '  Breaks: 11:30 AM – 11:54 AM (24 min)',
        '  Comment: Made-up note / over two lines',
      ].join('\n'),
    );
    expect(body).toContain(
      [
        'Tuesday, Jan 8 — 8.00 hours',
        '  Where: Main office (left from Yard)',
        '  When: 8:00 AM – 4:30 PM',
        '  Break: 30 min',
        '  Drive: Main office → Yard (12 mi)',
        '  Drive: Yard → Depot',
      ].join('\n'),
    );
    expect(body).toContain('Wednesday, Jan 9 — 8.00 hours\n  Time off: 8.00 hours PTO');
    expect(body).toContain(
      'Thursday, Jan 10 — 1.50 hours\n  Where: Client site\n  When: 9:00 AM – still clocked in\n  Remote: 1.50 hours',
    );
  });

  it('lists empty weekdays, and weekend days only when something is logged', () => {
    expect(body).toContain('Friday, Jan 11\n  Nothing logged');
    expect(body).toContain('Saturday, Jan 12 — 2.00 hours');
    expect(body).toContain('  Comment: Weekend catch-up');
    expect(body).not.toContain('Sunday');
  });

  it('works without a name, drives or commute', () => {
    const plain = buildWeekSummary(
      of(day('2030-01-07', { start: '08:00', end: '16:00' })),
      '2030-01-07',
      DEFAULT_DRIVING,
    );
    expect(plain.body.split('\n').slice(0, 3)).toEqual([
      'Week of Jan 7 – 13, 2030',
      '',
      'Hours worked: 8.00 (1 day)',
    ]);
    expect(plain.body).not.toContain('Miles');
  });

  it('checks an address looks like one', () => {
    expect(looksLikeEmail('sam@example.com')).toBe(true);
    expect(looksLikeEmail(' sam@example.com ')).toBe(true);
    expect(looksLikeEmail('sam@example')).toBe(false);
    expect(looksLikeEmail('sam example.com')).toBe(false);
    expect(looksLikeEmail('a@b.com, c@d.com')).toBe(false);
    expect(looksLikeEmail('')).toBe(false);
  });
});
