import { useEffect } from 'react';

import { useHydrated } from '@/hooks/useHydrated';
import { useSettings } from '@/store/settings';
import { nextReminders } from '@/timecard/plans';

import { syncPlanNotifications } from './planNotify';
import { useReminderState } from './useReminder';

/**
 * Keeps the reminder notifications in step with the list (CLAUDE.md §3.15).
 * Mounted once, in the tabs layout. Notification permission is asked for by
 * the clock-out reminder; once given, reminders are scheduled too.
 */
export function usePlanReminders(): void {
  const plans = useSettings((s) => s.plans);
  const requiredHours = useSettings((s) => s.requiredHours);
  const ready = useHydrated(useSettings);
  const permission = useReminderState((s) => s.permission);
  useEffect(() => {
    if (!ready) return;
    void syncPlanNotifications(nextReminders(plans, new Date(), requiredHours)).catch(() => {});
  }, [plans, requiredHours, ready, permission]);
}
