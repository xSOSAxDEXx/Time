import type { SummaryPlan } from './summaryPlan';

/**
 * Web version: browsers can't notify once the page is closed, so there's no
 * Friday notification; Settings has a button to email the summary instead.
 */
export const SUMMARY_NOTIFICATION = 'clocked-weekly-summary';
export const SUMMARY_KIND = 'weeklySummary';

export async function syncSummaryNotification(_plan: SummaryPlan | null): Promise<void> {}
export async function notifySummaryNow(_monday: string): Promise<void> {}
export function onSummaryTapped(_open: (monday: string) => void): () => void {
  return () => {};
}
