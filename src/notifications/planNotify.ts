import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { PlanReminder } from '@/timecard/plans';

/**
 * Reminders for work tasks and planned time off on the phone (Android).
 * Scheduled on the device, so they come with the app closed. Web twin:
 * planNotify.web.ts (the Week screen's "Coming up" card instead).
 */
export const PLAN_NOTIFICATION_PREFIX = 'clocked-plan-';
const CHANNEL = 'reminders';

let channelReady = false;
async function ensureChannel() {
  if (Platform.OS !== 'android' || channelReady) return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders and time off',
    description: 'Work tasks and planned time off you asked to be reminded about',
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.HIGH,
  });
  channelReady = true;
}

/** Replaces the scheduled reminders with these. */
export async function syncPlanNotifications(reminders: PlanReminder[]): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const want = new Map(reminders.map((r) => [PLAN_NOTIFICATION_PREFIX + r.id, r]));
  await Promise.all(
    scheduled
      .map((n) => n.identifier)
      .filter((id) => id.startsWith(PLAN_NOTIFICATION_PREFIX))
      .map((id) => Notifications.cancelScheduledNotificationAsync(id)),
  );
  if (!want.size || !(await Notifications.getPermissionsAsync()).granted) return;
  await ensureChannel();
  for (const [identifier, r] of want) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: r.title, body: r.body, data: { kind: 'plan', planId: r.id } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.at,
        channelId: CHANNEL,
      },
    });
  }
}
