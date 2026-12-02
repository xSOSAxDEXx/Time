import * as MailComposer from 'expo-mail-composer';
import { Linking } from 'react-native';

import { useEntries } from '@/store/entries';
import { useSettings } from '@/store/settings';
import { loggedDates, timeCard } from '@/timecard/calc';
import { addDays, mondayOf } from '@/timecard/dates';
import { buildWeekSummary, looksLikeEmail } from '@/timecard/weekSummary';

export type Outcome = { ok: boolean; message: string };

/**
 * Opens the email app with the week's summary filled in, to the address in
 * Settings; the person taps Send. Nothing is sent by Punch'd itself.
 * Works on the web too (it opens a mailto: link).
 */
export async function emailWeekSummary(anyDay: string): Promise<Outcome> {
  const {
    weeklySummaryEmail: raw,
    holidays,
    autoHolidays,
    requiredHours,
    driving,
    name,
  } = useSettings.getState();
  const to = raw.trim();
  if (!looksLikeEmail(to)) {
    return { ok: false, message: 'Add the email address to send it to first.' };
  }
  const monday = mondayOf(anyDay);
  const real = useEntries.getState().entries;
  // Counted company holidays, like the rest of the app.
  const first = loggedDates(real)[0] ?? monday;
  const { entries } = timeCard(
    real,
    { rules: holidays, auto: autoHolidays, requiredHours },
    first < monday ? first : monday,
    addDays(monday, 6),
  );
  const { subject, body } = buildWeekSummary(entries, monday, driving, name);
  try {
    if (await MailComposer.isAvailableAsync()) {
      await MailComposer.composeAsync({ recipients: [to], subject, body });
    } else {
      const q = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      await Linking.openURL(`mailto:${encodeURIComponent(to)}?${q}`);
    }
  } catch {
    return { ok: false, message: "Couldn't open an email app. Is one set up on this device?" };
  }
  return { ok: true, message: 'Summary ready in your email app. Tap Send there.' };
}
