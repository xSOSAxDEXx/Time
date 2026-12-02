import * as Calendar from 'expo-calendar/legacy';
import { Platform } from 'react-native';

import { EVENTS_AHEAD_DAYS, eventForPlan, type CalendarEvent } from './convert';
import type { Plan } from '@/timecard/plans';

/**
 * The phone's own calendar (Android), which shows Google and Outlook
 * calendars signed in on the phone. No account or server: Punch'd reads
 * and writes the calendars already there. Web twin: phone.web.ts.
 */
export const calendarSupported = () => Platform.OS === 'android';

export type CalendarAccess = 'granted' | 'undetermined' | 'denied';

const access = (p: { granted: boolean; canAskAgain: boolean }): CalendarAccess =>
  p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';

export async function getCalendarAccess(): Promise<CalendarAccess> {
  return access(await Calendar.getCalendarPermissionsAsync());
}

export async function requestCalendarAccess(): Promise<CalendarAccess> {
  return access(await Calendar.requestCalendarPermissionsAsync());
}

export type PhoneCalendar = { id: string; title: string; account: string; color: string };

/** Calendars that can be added to (a Google or Outlook account's own calendars). */
export async function writableCalendars(): Promise<PhoneCalendar[]> {
  const all = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  return all
    .filter((c) => c.allowsModifications)
    .map((c) => ({
      id: c.id,
      title: c.title || c.name || 'Calendar',
      account: c.source?.name ?? '',
      color: c.color ?? '',
    }));
}

/** An all-day event's times are UTC midnights: the same date at local midnight. */
const localDay = (d: Date) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** Events in every calendar from now through the next 60 days, soonest first. */
export async function upcomingEvents(now = new Date()): Promise<CalendarEvent[]> {
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  if (!calendars.length) return [];
  const names = new Map(calendars.map((c) => [c.id, c.title || c.name || '']));
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = new Date(from.getTime() + EVENTS_AHEAD_DAYS * 86_400_000);
  const events = await Calendar.getEventsAsync(
    calendars.map((c) => c.id),
    from,
    to,
  );
  return events
    .map((e) => {
      const allDay = !!e.allDay;
      const start = new Date(e.startDate);
      const end = new Date(e.endDate);
      return {
        id: e.id,
        title: e.title || '(No title)',
        start: allDay ? localDay(start) : start,
        end: allDay ? localDay(end) : end,
        allDay,
        calendar: names.get(e.calendarId) ?? '',
      };
    })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Adds the plan to a calendar, or updates the event it added before. Returns the event id. */
export async function putPlanEvent(calendarId: string, p: Plan): Promise<string> {
  const details = eventForPlan(p);
  if (p.calendarEventId) {
    try {
      await Calendar.updateEventAsync(p.calendarEventId, details);
      return p.calendarEventId;
    } catch {
      // Removed in the calendar app: add it again.
    }
  }
  return Calendar.createEventAsync(calendarId, details);
}

export async function deletePlanEvent(eventId: string): Promise<void> {
  await Calendar.deleteEventAsync(eventId);
}
