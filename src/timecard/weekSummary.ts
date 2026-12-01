/**
 * The weekly summary email (owner request, 1 Dec 2026): where, when and how
 * long you worked each day, miles, and each day's comment, as plain text
 * for any email app. Pure: built from the time card when it's sent, so it's
 * always up to date. Nothing is sent from here; see notifications/summary.ts.
 */
import { breakMinutes, formatBreak } from './breaks';
import { entryFor, totalWorked, weekStats } from './calc';
import {
  addDays,
  clockToHours,
  DAY_NAMES,
  formatClock,
  formatHours,
  formatShortDate,
  formatWeekRange,
  isWeekday,
  mondayOf,
  weekDates,
} from './dates';
import { drivingTotals, tripMiles } from './money';
import type { Driving } from '@/store/settings';
import { isEmptyEntry, type DateKey, type Entries, type Entry } from './types';

export type WeekSummary = { subject: string; body: string };

const clock = (t: string) => formatClock(clockToHours(t) ?? 0);
const miles = (m: number) => `${Math.round(m * 10) / 10} mi`;

/** Where you were: the place you clocked in at, else the day's Location. */
function where(e: Entry): string {
  const arrived = e.clockInPlace || e.location;
  if (!arrived) return '';
  return e.clockOutPlace && e.clockOutPlace !== arrived
    ? `${arrived} (left from ${e.clockOutPlace})`
    : arrived;
}

function dayLines(e: Entry, driving: Driving): string[] {
  const lines: string[] = [];
  const place = where(e);
  if (place) lines.push(`Where: ${place}`);
  if (e.start) lines.push(`When: ${clock(e.start)} – ${e.end ? clock(e.end) : 'still clocked in'}`);
  if (e.breaks?.length) {
    lines.push(
      `Breaks: ${e.breaks.map((b) => `${formatBreak(b)} (${breakMinutes(b)} min)`).join(', ')}`,
    );
  } else if (e.breakHours) {
    lines.push(`Break: ${Math.round(e.breakHours * 60)} min`);
  }
  if (e.remoteHours) lines.push(`Remote: ${formatHours(e.remoteHours)} hours`);
  if (e.timeOffHours) {
    lines.push(
      `Time off: ${formatHours(e.timeOffHours)} hours${e.timeOffType ? ` ${e.timeOffType}` : ''}`,
    );
  }
  for (const t of e.trips ?? []) {
    const m = tripMiles(t, driving.routes);
    lines.push(`Drive: ${t.from} → ${t.to}${m != null ? ` (${miles(m)})` : ''}`);
  }
  const comment = e.comment.trim();
  if (comment) lines.push(`Comment: ${comment.replace(/\s*\n\s*/g, ' / ')}`);
  return lines;
}

/**
 * The summary for the week holding `anyDay`. `entries` should include
 * counted company holidays (timeCard), like everywhere else.
 */
export function buildWeekSummary(
  entries: Entries,
  anyDay: DateKey,
  driving: Driving,
  name = '',
): WeekSummary {
  const monday = mondayOf(anyDay);
  const sunday = addDays(monday, 6);
  const week = weekStats(entries, monday);
  const drive = drivingTotals(entries, monday, sunday, driving);
  const totalMiles = drive.miles + drive.commuteMiles;

  const out: string[] = [
    `${name ? `${name}'s week` : 'Week'} of ${formatWeekRange(monday)}`,
    '',
    `Hours worked: ${formatHours(week.hours)} (${week.daysWorked} ${week.daysWorked === 1 ? 'day' : 'days'})`,
  ];
  if (week.timeOffHours) out.push(`Includes time off: ${formatHours(week.timeOffHours)} hours`);
  if (totalMiles || drive.trips) {
    const parts = [
      drive.trips ? `drives ${miles(drive.miles)}` : '',
      drive.commuteMiles
        ? `commute ${miles(drive.commuteMiles)} over ${drive.commuteDays} ${drive.commuteDays === 1 ? 'day' : 'days'}`
        : '',
    ].filter(Boolean);
    out.push(`Miles: ${miles(totalMiles)}${parts.length ? ` (${parts.join(', ')})` : ''}`);
    if (drive.unknownTrips) {
      out.push(
        `  ${drive.unknownTrips} ${drive.unknownTrips === 1 ? 'drive has' : 'drives have'} no miles yet (no route saved).`,
      );
    }
  }

  weekDates(monday).forEach((date, i) => {
    const e = entryFor(entries, date);
    // Weekends only when something's logged.
    if (isEmptyEntry(e) && !isWeekday(date)) return;
    const total = totalWorked(e);
    out.push(
      '',
      `${DAY_NAMES[i]}, ${formatShortDate(date)}${total > 0 ? ` — ${formatHours(total)} hours` : ''}`,
    );
    if (e.holiday) out.push(`  ${e.holiday}`);
    const lines = isEmptyEntry(e) ? ['Nothing logged'] : dayLines(e, driving);
    out.push(...lines.map((l) => `  ${l}`));
  });

  out.push(
    '',
    "Sent from Punch'd, from the time card on my phone. Hours and miles are my own records.",
  );
  return {
    subject: `Punch'd: week of ${formatWeekRange(monday)} — ${formatHours(week.hours)} hours`,
    body: out.join('\n'),
  };
}

/** A plain check that an address looks like one (the email app has the final say). */
export function looksLikeEmail(s: string): boolean {
  return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s.trim());
}
