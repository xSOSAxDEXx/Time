import { useEntries } from '@/store/entries';
import { useSettings } from '@/store/settings';
import { looksLikeEmail } from '@/timecard/weekSummary';

import { notifySummaryNow, syncSummaryNotification } from './summaryNotify';
import { fridayClockOut, nextSummaryPlan } from './summaryPlan';

/** Whether the weekly summary is on, with an address to send it to. */
export function summaryWanted(): boolean {
  const s = useSettings.getState();
  return s.weeklySummaryEnabled && looksLikeEmail(s.weeklySummaryEmail);
}

const quietly = (p: Promise<unknown>) => p.catch(() => {});

let watching = false;

/**
 * Sends the summary notification when you clock out on Friday, however it
 * happens: the button, the day editor, or answering "Clock out?" with the
 * app closed. So it runs from the entry file (index.ts), not a screen.
 * Then moves the 6 PM notification on to next Friday.
 */
export function watchFridayClockOut(): void {
  if (watching) return;
  watching = true;
  const start = () =>
    useEntries.subscribe((after, before) => {
      if (!summaryWanted()) return;
      const now = new Date();
      const monday = fridayClockOut(before.entries, after.entries, now);
      if (!monday) return;
      void quietly(
        notifySummaryNow(monday).then(() =>
          syncSummaryNotification(nextSummaryPlan(after.entries, now)),
        ),
      );
    });
  // Each start (headless ones too) moves the 6 PM notification on to the
  // coming Friday, so it keeps coming even if the app isn't opened all week.
  const ready = () => {
    start();
    if (summaryWanted()) {
      void quietly(
        syncSummaryNotification(nextSummaryPlan(useEntries.getState().entries, new Date())),
      );
    }
  };
  // Loading saved days isn't clocking out: only watch changes after that.
  if (useEntries.persist.hasHydrated() && useSettings.persist.hasHydrated()) ready();
  else {
    let left = 2;
    const one = () => --left === 0 && ready();
    for (const store of [useEntries, useSettings] as const) {
      if (store.persist.hasHydrated()) one();
      else {
        const stop = store.persist.onFinishHydration(() => {
          stop();
          one();
        });
      }
    }
  }
}
