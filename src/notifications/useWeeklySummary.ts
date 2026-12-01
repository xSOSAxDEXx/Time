import { router } from 'expo-router';
import { useEffect } from 'react';

import { useHydrated } from '@/hooks/useHydrated';
import { useToday } from '@/hooks/useToday';
import { useEntries } from '@/store/entries';
import { useSettings } from '@/store/settings';
import { looksLikeEmail } from '@/timecard/weekSummary';

import { emailWeekSummary } from './summaryMail';
import { onSummaryTapped, syncSummaryNotification } from './summaryNotify';
import { nextSummaryPlan } from './summaryPlan';
import { useReminderState } from './useReminder';

/**
 * Keeps the 6 PM Friday summary notification scheduled while the weekly
 * summary is on, and opens the email when it's tapped. Mounted once, in the
 * tabs layout. (Clocking out on Friday is watched in summaryWatch.ts.)
 */
export function useWeeklySummary(): void {
  const enabled = useSettings((s) => s.weeklySummaryEnabled);
  const email = useSettings((s) => s.weeklySummaryEmail);
  const entries = useEntries((s) => s.entries);
  const permission = useReminderState((s) => s.permission);
  const entriesReady = useHydrated(useEntries);
  const settingsReady = useHydrated(useSettings);
  const ready = entriesReady && settingsReady;
  const today = useToday();

  const wanted = enabled && looksLikeEmail(email);
  const plan = wanted ? nextSummaryPlan(entries, new Date()) : null;
  const key = plan ? `${plan.monday}|${plan.fireAt.getTime()}` : null;

  useEffect(() => {
    if (!ready) return;
    void syncSummaryNotification(plan).catch(() => {});
    // `key` holds everything about the plan that matters; `today` and
    // `permission` re-check it after midnight and once notifications are allowed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key, today, permission]);

  useEffect(
    () =>
      onSummaryTapped((monday) => {
        router.navigate('/settings');
        void emailWeekSummary(monday);
      }),
    [],
  );
}
