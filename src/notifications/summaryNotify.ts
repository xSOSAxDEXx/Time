import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { formatWeekRange } from '@/timecard/dates';

import type { SummaryPlan } from './summaryPlan';

/**
 * The weekly summary's notification on the phone (Android): "Your week's
 * summary is ready", tapped to open the email. Scheduled on the device, so
 * it comes with the app closed.
 */

export const SUMMARY_NOTIFICATION = 'clocked-weekly-summary';
const CHANNEL = 'weekly-summary';
export const SUMMARY_KIND = 'weeklySummary';

let channelReady = false;
async function ensureChannel() {
  if (Platform.OS !== 'android' || channelReady) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Weekly summary',
    description: "When your week's summary email is ready to send",
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.HIGH,
  });
  channelReady = true;
}

const allowed = async () => (await Notifications.getPermissionsAsync()).granted;

function content(monday: string) {
  return {
    title: "Your week's summary is ready",
    body: `Week of ${formatWeekRange(monday)}. Tap to email it.`,
    data: { kind: SUMMARY_KIND, monday },
  };
}

/** Schedules the 6 PM Friday notification (replacing any earlier one), or cancels it. */
export async function syncSummaryNotification(plan: SummaryPlan | null): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(SUMMARY_NOTIFICATION);
  if (!plan || !(await allowed())) return;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: SUMMARY_NOTIFICATION,
    content: content(plan.monday),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: plan.fireAt,
      channelId: CHANNEL,
    },
  });
}

/** Shows the notification now (clocked out on Friday). */
export async function notifySummaryNow(monday: string): Promise<void> {
  if (!(await allowed())) return;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: `${SUMMARY_NOTIFICATION}-${monday}`,
    content: content(monday),
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  });
}

/** Taps already handled, so the one that started the app isn't handled twice. */
const handled = new Set<string>();

/** Calls `open` with the week when the summary notification is tapped. */
export function onSummaryTapped(open: (monday: string) => void): () => void {
  const handle = (r: Notifications.NotificationResponse | null) => {
    const data = r?.notification.request.content.data;
    if (data?.kind !== SUMMARY_KIND || typeof data.monday !== 'string') return;
    // Both the start-up check and the listener can report the same tap.
    const key = `${r!.notification.request.identifier}@${r!.notification.date}`;
    if (handled.has(key)) return;
    handled.add(key);
    // Handled once: the app shouldn't open the email again the next time it starts.
    Notifications.clearLastNotificationResponse();
    open(data.monday);
  };
  void Notifications.getLastNotificationResponseAsync().then(handle, () => {});
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
