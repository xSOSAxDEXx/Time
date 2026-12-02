import type { HolidayRule } from '../holidays';
import {
  fillTimeOff,
  newPlanId,
  nextReminders,
  planDates,
  planName,
  planWhen,
  reminderAt,
  reminderText,
  timeOffDays,
  unfillTimeOff,
  upcomingPlans,
  type Plan,
} from '../plans';
import { emptyEntry, type Entry } from '../types';

// Made-up plans only (CLAUDE.md §7). 2030-01-07 is a Monday.
const task = (f: Partial<Plan> = {}): Plan => ({
  id: 'plan-1',
  kind: 'task',
  title: 'Safety training',
  date: '2030-01-09',
  time: '09:30',
  ...f,
});
const off = (f: Partial<Plan> = {}): Plan => ({
  id: 'plan-2',
  kind: 'timeOff',
  title: '',
  date: '2030-01-10',
  endDate: '2030-01-15',
  timeOffType: 'PTO',
  ...f,
});
const day = (date: string, f: Partial<Entry> = {}): Entry => ({ ...emptyEntry(date), ...f });
const NEW_YEAR: HolidayRule = {
  id: 'ny',
  name: 'Made-up day',
  kind: 'fixed',
  month: 1,
  day: 14,
  observed: false,
};

describe('planned time off', () => {
  it('covers the work days, not weekends or company holidays', () => {
    expect(timeOffDays(off(), [])).toEqual([
      '2030-01-10',
      '2030-01-11',
      '2030-01-14',
      '2030-01-15',
    ]);
    expect(timeOffDays(off(), [NEW_YEAR])).toEqual(['2030-01-10', '2030-01-11', '2030-01-15']);
    expect(timeOffDays(task(), [])).toEqual([]);
  });

  it('fills only days with nothing logged, at the required hours unless set', () => {
    const entries = { '2030-01-11': day('2030-01-11', { start: '08:00' }) };
    expect(fillTimeOff(entries, off({ endDate: '2030-01-11' }), [], 8)).toEqual({
      '2030-01-10': { timeOffType: 'PTO', timeOffHours: 8 },
    });
    expect(fillTimeOff({}, off({ endDate: undefined, hours: 4 }), [], 8)).toEqual({
      '2030-01-10': { timeOffType: 'PTO', timeOffHours: 4 },
    });
  });

  it('removing it clears only the days still as it left them', () => {
    const entries = {
      '2030-01-10': day('2030-01-10', { timeOffType: 'PTO', timeOffHours: 8 }),
      '2030-01-11': day('2030-01-11', {
        timeOffType: 'PTO',
        timeOffHours: 8,
        comment: 'Called in',
      }),
      '2030-01-14': day('2030-01-14', { timeOffType: 'PTO', timeOffHours: 4 }),
    };
    expect(unfillTimeOff(entries, off(), [], 8)).toEqual(['2030-01-10']);
  });

  it('is reminded the work day before at 3 PM (Friday for a Monday)', () => {
    expect(reminderAt(off())).toEqual(new Date(2030, 0, 9, 15));
    expect(reminderAt(off({ date: '2030-01-14' }))).toEqual(new Date(2030, 0, 11, 15));
    expect(reminderText(off(), 8)).toEqual({
      title: 'PTO starts tomorrow',
      body: 'Thu, Jan 10 – Tue, Jan 15 · 8 h a day.',
    });
    expect(
      reminderText(off({ date: '2030-01-14', endDate: '2030-01-14', title: 'Dentist' }), 8),
    ).toEqual({ title: 'PTO starts Mon, Jan 14', body: 'Mon, Jan 14 · 8 h. · Dentist' });
  });
});

describe('work tasks', () => {
  it('are reminded at their time, or 8 AM with none', () => {
    expect(reminderAt(task())).toEqual(new Date(2030, 0, 9, 9, 30));
    expect(reminderAt(task({ time: '' }))).toEqual(new Date(2030, 0, 9, 8));
    expect(reminderText(task(), 8)).toEqual({
      title: 'Safety training',
      body: 'Today at 9:30 AM.',
    });
  });

  it('read well in a list', () => {
    expect([planName(task()), planDates(task()), planWhen(task(), 8)]).toEqual([
      'Safety training',
      'Wed, Jan 9',
      '9:30 AM',
    ]);
    expect([planName(off({ title: 'Beach' })), planDates(off()), planWhen(off(), 8)]).toEqual([
      'PTO: Beach',
      'Thu, Jan 10 – Tue, Jan 15',
      '8 h a day',
    ]);
  });
});

describe('the list and its reminders', () => {
  it('shows what is not over yet, soonest first', () => {
    const plans = [off(), task({ id: 'a', date: '2030-01-08' }), task({ id: 'b' })];
    expect(upcomingPlans(plans, '2030-01-09').map((p) => p.id)).toEqual(['b', 'plan-2']);
    // Time off still going counts.
    expect(upcomingPlans([off()], '2030-01-14')).toHaveLength(1);
  });

  it('schedules only reminders still to come', () => {
    const now = new Date(2030, 0, 9, 10);
    expect(nextReminders([task(), off()], now, 8).map((r) => r.id)).toEqual(['plan-2']);
  });

  it('makes ids that don’t clash', () => {
    expect(newPlanId([task({ id: 'plan-5' })], 5)).toBe('plan-6');
  });
});
