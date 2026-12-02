/**
 * Turning phone calendar events into reminders and time off, and back
 * (owner request, 2 Dec 2026: link with Google or Outlook through the
 * phone's calendar). Pure; the calendar itself is in phone.ts.
 */
import { addDays, clockTimeOf, fromKey, toKey } from '@/timecard/dates';
import { lastDay, planName, type Plan, type PlanKind } from '@/timecard/plans';
import type { DateKey } from '@/timecard/types';

/** An event from the phone's calendar, as Punch'd needs it. */
export type CalendarEvent = {
  id: string;
  title: string;
  /** Local time; for an all-day event, midnight of its first day. */
  start: Date;
  /** For an all-day event, midnight after its last day. */
  end: Date;
  allDay: boolean;
  calendar: string;
};

/** How far ahead upcoming events are listed. */
export const EVENTS_AHEAD_DAYS = 60;

/** Words in an event's title that suggest it's time off. */
const TIME_OFF_WORDS = /\b(pto|vacation|holiday|day off|time off|leave|out of office|ooo)\b/i;

/** The days an event covers: its first and last (local) date. */
export function eventDays(e: CalendarEvent): { date: DateKey; endDate: DateKey } {
  const date = toKey(e.start);
  // An all-day event ends at midnight after its last day; a timed one on its day.
  const endKey = toKey(new Date(e.end.getTime() - (e.allDay ? 1 : 0)));
  return { date, endDate: endKey < date ? date : endKey };
}

/** Whether the event looks like time off (to suggest it, not decide). */
export function looksLikeTimeOff(e: CalendarEvent, timeOffTypes: string[]): boolean {
  if (TIME_OFF_WORDS.test(e.title)) return true;
  const t = e.title.toLowerCase();
  return timeOffTypes.some((type) => type && t.includes(type.toLowerCase()));
}

/** The time off type an event's title names, if any. */
function typeIn(title: string, timeOffTypes: string[]): string {
  const t = title.toLowerCase();
  return timeOffTypes.find((type) => type && t.includes(type.toLowerCase())) ?? '';
}

/**
 * What to fill in when an event becomes a reminder or time off. The person
 * sees it in the editor before anything is saved.
 */
export function planFromEvent(
  e: CalendarEvent,
  kind: PlanKind,
  timeOffTypes: string[],
): Omit<Plan, 'id'> {
  const { date, endDate } = eventDays(e);
  if (kind === 'task') {
    return { kind, title: e.title, date, time: e.allDay ? '' : clockTimeOf(e.start) };
  }
  const type = typeIn(e.title, timeOffTypes) || timeOffTypes[0] || '';
  return {
    kind,
    // The type is shown on its own; a title that's only the type adds nothing.
    title: e.title.trim().toLowerCase() === type.toLowerCase() ? '' : e.title,
    date,
    endDate,
    timeOffType: type,
  };
}

/** The event details for a plan added to the phone's calendar. */
export type EventDetails = {
  title: string;
  startDate: Date;
  endDate: Date;
  allDay: boolean;
  /** All-day events are stored in UTC on Android, or they shift by a day. */
  timeZone?: string;
  notes: string;
};

const utcMidnight = (d: DateKey) => {
  const local = fromKey(d);
  return new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()));
};

/** How long a task with a time is in the calendar. */
export const TASK_EVENT_MINUTES = 30;

export function eventForPlan(p: Plan): EventDetails {
  const notes = "Added by Punch'd.";
  if (p.kind === 'task' && p.time) {
    const [h, m] = p.time.split(':').map(Number);
    const start = fromKey(p.date);
    start.setHours(h, m);
    return {
      title: planName(p),
      startDate: start,
      endDate: new Date(start.getTime() + TASK_EVENT_MINUTES * 60_000),
      allDay: false,
      notes,
    };
  }
  return {
    title: planName(p),
    startDate: utcMidnight(p.date),
    endDate: utcMidnight(addDays(lastDay(p), 1)),
    allDay: true,
    timeZone: 'UTC',
    notes,
  };
}
