import { isInProgress, LONG_SHIFT_HOURS } from './calc';
import { addDays, clockToHours, fromKey } from './dates';
import type { DateKey, Entries } from './types';

/**
 * Which day "Clock out now" closes. Normally today; but just after midnight,
 * with nothing started today and yesterday's shift still open, it's
 * yesterday's overnight shift.
 *
 * With `now`, yesterday's shift only counts while it could still be going:
 * started less than 16 hours ago (the long-shift check). After that it's a
 * clock out that was missed, and today is a new day (owner's phone test,
 * 2 Dec 2026: arriving in the morning asked nothing because yesterday was
 * never clocked out).
 */
export function clockOutDate(entries: Entries, today: DateKey, now?: Date): DateKey {
  const todays = entries[today];
  if (todays?.start) return today;
  const yesterday = addDays(today, -1);
  const prev = entries[yesterday];
  if (!prev || !isInProgress(prev)) return today;
  if (now) {
    const started = fromKey(yesterday).getTime() + (clockToHours(prev.start) ?? 0) * 3600_000;
    if (now.getTime() - started > LONG_SHIFT_HOURS * 3600_000) return today;
  }
  return yesterday;
}
