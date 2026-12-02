/**
 * Logging time off in fewer taps (owner request, 2 Dec 2026: "adding time
 * off is finicky"). Picking a type fills in the hours: a full day when
 * nothing else is logged, or what's left of the day after a shift.
 */
import { totalWorked } from './calc';
import type { Entry } from './types';

type TimeOffPatch = Pick<Entry, 'timeOffType' | 'timeOffHours'>;

const quarter = (h: number) => Math.round(h * 4) / 4;

/** The hours to fill in for time off on this day: the rest of the required hours. */
export function suggestedTimeOff(e: Entry, requiredHours: number): number {
  const worked = e.end ? totalWorked({ ...e, timeOffHours: 0 }) : e.remoteHours;
  return quarter(Math.max(0, requiredHours - worked));
}

/**
 * The change when a time off type is picked. Hours already typed are kept;
 * with none, the rest of the day is filled in. Clearing the type ('')
 * clears the hours too, so the day isn't left with hours and no type.
 */
export function pickTimeOffType(e: Entry, type: string, requiredHours: number): TimeOffPatch {
  if (!type) return { timeOffType: '', timeOffHours: 0 };
  return {
    timeOffType: type,
    timeOffHours: e.timeOffHours > 0 ? e.timeOffHours : suggestedTimeOff(e, requiredHours),
  };
}

/** Quick amounts: a full day and half a day of the required hours. */
export function timeOffAmounts(requiredHours: number): { label: string; hours: number }[] {
  const h = (n: number) => `${Math.round(n * 100) / 100} h`;
  return [
    { label: `Full day (${h(requiredHours)})`, hours: requiredHours },
    { label: `Half day (${h(requiredHours / 2)})`, hours: quarter(requiredHours / 2) },
  ];
}
