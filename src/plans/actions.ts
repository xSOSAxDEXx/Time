import type { Outcome } from '@/backup/backup';
import { calendarSupported, deletePlanEvent, putPlanEvent } from '@/calendar/phone';
import { requestPermission } from '@/notifications/scheduler';
import { useReminderState } from '@/notifications/useReminder';
import { useEntries } from '@/store/entries';
import { useSettings } from '@/store/settings';
import { fillTimeOff, lastDay, MAX_PLANS, unfillTimeOff, type Plan } from '@/timecard/plans';

/**
 * Saving and removing reminders and planned time off (CLAUDE.md §3.15):
 * fills the time off into the time card, adds it to the phone's calendar
 * if asked, and keeps the list. The reminders follow (usePlanReminders).
 */

/** Holidays only take time off's place while they're counted automatically. */
const countedHolidays = () => {
  const s = useSettings.getState();
  return s.autoHolidays ? s.holidays : [];
};

function unfill(p: Plan) {
  if (p.kind !== 'timeOff') return;
  const { entries, clearDay } = useEntries.getState();
  for (const d of unfillTimeOff(
    entries,
    p,
    countedHolidays(),
    useSettings.getState().requiredHours,
  ))
    clearDay(d);
}

/** Fills the time off in; returns how many days. */
function fill(p: Plan): number {
  if (p.kind !== 'timeOff') return 0;
  const { entries, updateDay } = useEntries.getState();
  const days = fillTimeOff(entries, p, countedHolidays(), useSettings.getState().requiredHours);
  for (const [d, patch] of Object.entries(days)) updateDay(d, patch);
  return Object.keys(days).length;
}

/** Asks for notification permission the first time a reminder is saved (phone only). */
async function askForNotifications() {
  const { permission, setPermission } = useReminderState.getState();
  if (permission === 'undetermined') setPermission(await requestPermission());
}

const daysWord = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/**
 * Saves a new or changed plan. `toCalendar`: add it to the calendar chosen
 * in Settings (Android), or take it out if it was added before.
 */
export async function savePlan(plan: Plan, toCalendar: boolean): Promise<Outcome> {
  const settings = useSettings.getState();
  const previous = settings.plans.find((p) => p.id === plan.id);
  const notes: string[] = [];

  // Time off moved or changed: take the old days back first.
  if (previous) unfill(previous);
  const filled = fill(plan);
  if (plan.kind === 'timeOff') {
    notes.push(
      filled
        ? `Time off filled in on ${daysWord(filled)}.`
        : 'Nothing to fill in: those days already have something logged, or are weekends or holidays.',
    );
  }

  let saved: Plan = { ...plan, calendarEventId: previous?.calendarEventId };
  if (calendarSupported()) {
    try {
      if (toCalendar && settings.calendarId) {
        saved = { ...saved, calendarEventId: await putPlanEvent(settings.calendarId, saved) };
        notes.push('Added to your calendar.');
      } else if (saved.calendarEventId) {
        await deletePlanEvent(saved.calendarEventId).catch(() => {});
        saved = { ...saved, calendarEventId: undefined };
      }
    } catch {
      notes.push("Couldn't add it to your calendar. Check calendar access in Settings.");
    }
  }
  if (!saved.calendarEventId) delete saved.calendarEventId;

  const others = settings.plans.filter((p) => p.id !== plan.id);
  // Over the limit, the plans that ended longest ago go first.
  const plans = [...others, saved]
    .sort((a, b) => lastDay(b).localeCompare(lastDay(a)))
    .slice(0, MAX_PLANS);
  useSettings.getState().update({ plans });
  await askForNotifications();
  return { ok: true, message: ['Saved.', ...notes].join(' ') };
}

/** Removes a plan, its time off (days still as it left them) and its calendar event. */
export async function removePlan(id: string): Promise<void> {
  const settings = useSettings.getState();
  const plan = settings.plans.find((p) => p.id === id);
  if (!plan) return;
  unfill(plan);
  if (plan.calendarEventId && calendarSupported()) {
    await deletePlanEvent(plan.calendarEventId).catch(() => {});
  }
  useSettings.getState().update({ plans: settings.plans.filter((p) => p.id !== id) });
}
