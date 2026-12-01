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
  // Loading saved days isn't clocking out: only watch changes after that.
  if (useEntries.persist.hasHydrated()) start();
  else {
    const stop = useEntries.persist.onFinishHydration(() => {
      stop();
      start();
    });
  }
}
