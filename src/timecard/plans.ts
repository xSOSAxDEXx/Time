/**
 * Reminders and planned time off (owner request, 2 Dec 2026). Pure, like
 * calc.ts; the notifications are in notifications/planNotify.ts.
 *
 * - A **work task** ("Safety training", "Badge renewal") is reminded at its
 *   time on its day, or at 8 AM when it has no time.
 * - **Time off** is filled into the time card for each work day it covers
 *   (Monday to Friday, not company holidays), like a company holiday, and
 *   reminded the work day before at 3 PM. Only days with nothing logged are
 *   filled; removing it takes the time off back off the days still as it
 *   left them.
 */
import {
  addDays,
  clockToHours,
  DAY_NAMES,
  formatClock,
  formatShortDate,
  fromKey,
  isWeekday,
  weekdayIndex,
} from './dates';
import { holidaysBetween, type HolidayRule } from './holidays';
import { isEmptyEntry, type ClockTime, type DateKey, type Entries, type Entry } from './types';

export type PlanKind = 'task' | 'timeOff';

export type Plan = {
  id: string;
  kind: PlanKind;
  /** What it is: "Safety training". For time off, an optional note ("Beach trip"). */
  title: string;
  /** The day (time off: the first day). */
  date: DateKey;
  /** Time off only: the last day (inclusive). Same as `date` for one day. */
  endDate?: DateKey;
  /** Work task only: when, or '' for no set time. */
  time?: ClockTime;
  /** Time off only: the type from Settings (PTO, Floating, ...). */
  timeOffType?: string;
  /** Time off only: hours a day. */
  hours?: number;
  /** The event this added to the phone's calendar, to remove it with the plan. */
  calendarEventId?: string;
};

/** A task with no time is reminded at 8 AM. */
export const TASK_DEFAULT_HOUR = 8;
/** Time off is reminded the work day before, at 3 PM. */
export const TIME_OFF_REMINDER_HOUR = 15;
/** Time off covers at most this many days (a long leave is split up). */
export const MAX_TIME_OFF_DAYS = 62;
/** At most this many reminders are kept. */
export const MAX_PLANS = 200;

export const lastDay = (p: Plan): DateKey =>
  p.kind === 'timeOff' && p.endDate && p.endDate > p.date ? p.endDate : p.date;

/** The work days time off covers: Monday to Friday, without company holidays. */
export function timeOffDays(p: Plan, rules: HolidayRule[]): DateKey[] {
  if (p.kind !== 'timeOff') return [];
  const end = lastDay(p);
  const holidays = holidaysBetween(rules, p.date, end);
  const out: DateKey[] = [];
  for (let d = p.date, n = 0; d <= end && n < MAX_TIME_OFF_DAYS; d = addDays(d, 1), n++) {
    if (isWeekday(d) && !holidays.has(d)) out.push(d);
  }
  return out;
}

type TimeOffPatch = Pick<Entry, 'timeOffType' | 'timeOffHours'>;

const timeOffOf = (p: Plan, requiredHours: number): TimeOffPatch => ({
  timeOffType: p.timeOffType ?? '',
  timeOffHours: p.hours != null && p.hours > 0 ? p.hours : requiredHours,
});

/** The days to fill in for time off: only those with nothing logged. */
export function fillTimeOff(
  entries: Entries,
  p: Plan,
  rules: HolidayRule[],
  requiredHours: number,
): Record<DateKey, TimeOffPatch> {
  const out: Record<DateKey, TimeOffPatch> = {};
  for (const d of timeOffDays(p, rules)) {
    const e = entries[d];
    if (!e || isEmptyEntry(e)) out[d] = timeOffOf(p, requiredHours);
  }
  return out;
}

/** True when a day holds this time off and nothing else (so removing it is safe). */
function onlyThisTimeOff(e: Entry, t: TimeOffPatch): boolean {
  return (
    isEmptyEntry({ ...e, timeOffType: '', timeOffHours: 0 }) &&
    e.timeOffType === t.timeOffType &&
    e.timeOffHours === t.timeOffHours
  );
}

/** The days to clear when time off is removed: those still exactly as it filled them. */
export function unfillTimeOff(
  entries: Entries,
  p: Plan,
  rules: HolidayRule[],
  requiredHours: number,
): DateKey[] {
  const t = timeOffOf(p, requiredHours);
  return timeOffDays(p, rules).filter((d) => entries[d] && onlyThisTimeOff(entries[d], t));
}

/** The work day before a date (Friday before a Monday). */
function workDayBefore(d: DateKey): DateKey {
  let x = addDays(d, -1);
  while (!isWeekday(x)) x = addDays(x, -1);
  return x;
}

/** When to remind about it. */
export function reminderAt(p: Plan): Date {
  if (p.kind === 'timeOff') {
    const d = fromKey(workDayBefore(p.date));
    d.setHours(TIME_OFF_REMINDER_HOUR);
    return d;
  }
  const d = fromKey(p.date);
  const h = p.time ? clockToHours(p.time) : null;
  d.setMinutes(Math.round((h ?? TASK_DEFAULT_HOUR) * 60));
  return d;
}

const hoursText = (h: number) => `${Math.round(h * 100) / 100} h`;

/** "Thu, Jan 10". */
const dayDate = (d: DateKey) => `${DAY_NAMES[weekdayIndex(d)].slice(0, 3)}, ${formatShortDate(d)}`;

/** "Fri, Jan 11" or "Mon, Jan 14 – Fri, Jan 18". */
export function planDates(p: Plan): string {
  const end = lastDay(p);
  return end === p.date ? dayDate(p.date) : `${dayDate(p.date)} – ${dayDate(end)}`;
}

/** The one-line name for a list: "Safety training" or "PTO: Beach trip". */
export function planName(p: Plan): string {
  if (p.kind === 'task') return p.title || 'Work task';
  const type = p.timeOffType || 'Time off';
  return p.title ? `${type}: ${p.title}` : type;
}

/** When, in words: "9:30 AM", "All day", or "8 h a day". */
export function planWhen(p: Plan, requiredHours: number): string {
  if (p.kind === 'task') {
    const h = p.time ? clockToHours(p.time) : null;
    return h != null ? formatClock(h) : 'No set time';
  }
  const h = timeOffOf(p, requiredHours).timeOffHours;
  return lastDay(p) === p.date ? hoursText(h) : `${hoursText(h)} a day`;
}

/** The reminder notification's words. */
export function reminderText(p: Plan, requiredHours: number): { title: string; body: string } {
  if (p.kind === 'task') {
    const h = p.time ? clockToHours(p.time) : null;
    return {
      title: p.title || 'Work task',
      body: h != null ? `Today at ${formatClock(h)}.` : 'Today.',
    };
  }
  const end = lastDay(p);
  return {
    title: `${p.timeOffType || 'Time off'} starts ${p.date === addDays(workDayBefore(p.date), 1) ? 'tomorrow' : dayDate(p.date)}`,
    body: [
      end === p.date ? dayDate(p.date) : planDates(p),
      `${planWhen(p, requiredHours)}.`,
      p.title,
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

/** Plans not over yet, soonest first. */
export function upcomingPlans(plans: Plan[], today: DateKey): Plan[] {
  return plans
    .filter((p) => lastDay(p) >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
}

export type PlanReminder = { id: string; at: Date; title: string; body: string };

/** The reminders still to come, soonest first (Android keeps a limited number). */
export function nextReminders(
  plans: Plan[],
  now: Date,
  requiredHours: number,
  limit = 30,
): PlanReminder[] {
  return plans
    .map((p) => ({ p, at: reminderAt(p) }))
    .filter(({ at }) => at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, limit)
    .map(({ p, at }) => ({ id: p.id, at, ...reminderText(p, requiredHours) }));
}

/** A new id that won't clash with the ones in use. */
export function newPlanId(plans: Plan[], now = Date.now()): string {
  let n = now;
  while (plans.some((p) => p.id === `plan-${n}`)) n++;
  return `plan-${n}`;
}
