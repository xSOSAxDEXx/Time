import type { CalendarEvent } from './convert';
import type { Plan } from '@/timecard/plans';
import type { CalendarAccess, PhoneCalendar } from './phone';

/** Web version: a browser can't reach the phone's calendar. */
export const calendarSupported = () => false;
export async function getCalendarAccess(): Promise<CalendarAccess> {
  return 'denied';
}
export async function requestCalendarAccess(): Promise<CalendarAccess> {
  return 'denied';
}
export async function writableCalendars(): Promise<PhoneCalendar[]> {
  return [];
}
export async function upcomingEvents(): Promise<CalendarEvent[]> {
  return [];
}
export async function putPlanEvent(_calendarId: string, _p: Plan): Promise<string> {
  return '';
}
export async function deletePlanEvent(_eventId: string): Promise<void> {}
