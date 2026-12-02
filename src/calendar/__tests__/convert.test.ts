import {
  eventDays,
  eventForPlan,
  looksLikeTimeOff,
  planFromEvent,
  type CalendarEvent,
} from '../convert';

// Made-up events only (CLAUDE.md §7).
const ev = (f: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1',
  title: 'Safety training',
  start: new Date(2030, 0, 9, 9, 30),
  end: new Date(2030, 0, 9, 11),
  allDay: false,
  calendar: 'Work',
  ...f,
});
const allDay = (title: string, from: number, toExclusive: number) =>
  ev({ title, allDay: true, start: new Date(2030, 0, from), end: new Date(2030, 0, toExclusive) });
const TYPES = ['PTO', 'Floating', 'Company Holiday', 'Unpaid'];

describe('calendar events to reminders and time off', () => {
  it('a timed event becomes a reminder at its time', () => {
    expect(planFromEvent(ev(), 'task', TYPES)).toEqual({
      kind: 'task',
      title: 'Safety training',
      date: '2030-01-09',
      time: '09:30',
    });
    expect(planFromEvent(allDay('Badge renewal', 9, 10), 'task', TYPES).time).toBe('');
  });

  it('an all-day event over several days becomes time off for those days', () => {
    const trip = allDay('Vacation – lake', 14, 19);
    expect(eventDays(trip)).toEqual({ date: '2030-01-14', endDate: '2030-01-18' });
    expect(looksLikeTimeOff(trip, TYPES)).toBe(true);
    expect(planFromEvent(trip, 'timeOff', TYPES)).toEqual({
      kind: 'timeOff',
      title: 'Vacation – lake',
      date: '2030-01-14',
      endDate: '2030-01-18',
      timeOffType: 'PTO',
    });
  });

  it('picks the type the title names, and drops a title that is only the type', () => {
    expect(planFromEvent(allDay('Floating', 10, 11), 'timeOff', TYPES)).toMatchObject({
      title: '',
      timeOffType: 'Floating',
    });
    expect(looksLikeTimeOff(ev(), TYPES)).toBe(false);
  });
});

describe('reminders and time off to calendar events', () => {
  it('a task with a time is a 30-minute event', () => {
    const e = eventForPlan({
      id: 'p',
      kind: 'task',
      title: 'Training',
      date: '2030-01-09',
      time: '09:30',
    });
    expect(e).toMatchObject({ title: 'Training', allDay: false });
    expect(e.startDate).toEqual(new Date(2030, 0, 9, 9, 30));
    expect(e.endDate).toEqual(new Date(2030, 0, 9, 10));
  });

  it('time off is an all-day event, stored in UTC so it lands on the right days', () => {
    const e = eventForPlan({
      id: 'p',
      kind: 'timeOff',
      title: '',
      date: '2030-01-14',
      endDate: '2030-01-18',
      timeOffType: 'PTO',
    });
    expect(e).toMatchObject({ title: 'PTO', allDay: true, timeZone: 'UTC' });
    expect(e.startDate.toISOString()).toBe('2030-01-14T00:00:00.000Z');
    expect(e.endDate.toISOString()).toBe('2030-01-19T00:00:00.000Z');
  });
});
