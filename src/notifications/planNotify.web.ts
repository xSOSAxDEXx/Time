import type { PlanReminder } from '@/timecard/plans';

/** Web version: a closed page can't notify; the Week screen shows what's coming up. */
export const PLAN_NOTIFICATION_PREFIX = 'clocked-plan-';
export async function syncPlanNotifications(_reminders: PlanReminder[]): Promise<void> {}
