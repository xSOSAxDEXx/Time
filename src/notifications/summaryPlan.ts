/**
 * When the weekly summary is ready (owner choice, 1 Dec 2026): when you
 * clock out on Friday, or at 6 PM Friday if you haven't by then. Pure, like
 * plan.ts. Weeks run Monday to Sunday.
 */
import { addDays, fromKey, mondayOf, toKey } from '@/timecard/dates';
import type { DateKey, Entries } from '@/timecard/types';

/** 6 PM Friday, when the summary comes if you haven't clocked out. */
export const SUMMARY_HOUR = 18;

export type SummaryPlan = { monday: DateKey; fireAt: Date };

const fridayOf = (day: DateKey) => addDays(mondayOf(day), 4);

function sixPm(friday: DateKey): Date {
  const d = fromKey(friday);
  d.setHours(SUMMARY_HOUR, 0, 0, 0);
  return d;
}

/**
 * The 6 PM Friday notification to have scheduled: this week's, unless it's
 * past or you've already clocked out on Friday (that sent it), else next
 * week's.
 */
export function nextSummaryPlan(entries: Entries, now: Date): SummaryPlan {
  const friday = fridayOf(toKey(now));
  if (!entries[friday]?.end && now < sixPm(friday)) {
    return { monday: mondayOf(friday), fireAt: sixPm(friday) };
  }
  const next = addDays(friday, 7);
  return { monday: mondayOf(next), fireAt: sixPm(next) };
}

/**
 * The week to send now, if this change to the time card is clocking out on
 * Friday before 6 PM (after 6 PM the summary has already come). Null
 * otherwise.
 */
export function fridayClockOut(before: Entries, after: Entries, now: Date): DateKey | null {
  const today = toKey(now);
  if (today !== fridayOf(today) || now >= sixPm(today)) return null;
  return after[today]?.end && !before[today]?.end ? mondayOf(today) : null;
}
