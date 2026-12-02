import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import {
  calendarSupported,
  getCalendarAccess,
  requestCalendarAccess,
  writableCalendars,
  type CalendarAccess,
  type PhoneCalendar,
} from '@/calendar/phone';
import { openAppSettings } from '@/notifications/scheduler';
import { useSettings } from '@/store/settings';
import { useToday } from '@/hooks/useToday';
import { upcomingPlans } from '@/timecard/plans';
import { space } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { ChoiceChips } from './ChoiceChips';
import { Labeled, Section } from './Section';

const NONE = "Don't add";

/** Calendar names that are easy to tell apart: "Work (name@company.com)". */
function label(c: PhoneCalendar, all: PhoneCalendar[]): string {
  const clash = all.filter((x) => x.title === c.title).length > 1;
  return clash && c.account ? `${c.title} (${c.account})` : c.title;
}

/**
 * Reminders and the phone's calendar (CLAUDE.md §3.15). Google and Outlook
 * calendars are reached through the phone: whichever accounts are signed in
 * on it. Android only; the web says so.
 */
export function CalendarSection() {
  const plans = useSettings((s) => s.plans);
  const calendarId = useSettings((s) => s.calendarId);
  const update = useSettings((s) => s.update);
  const today = useToday();
  const count = upcomingPlans(plans, today).length;
  const [access, setAccess] = useState<CalendarAccess | null>(null);
  const [calendars, setCalendars] = useState<PhoneCalendar[]>([]);
  const supported = calendarSupported();

  useEffect(() => {
    if (!supported) return;
    const check = () =>
      void getCalendarAccess().then(async (a) => {
        setAccess(a);
        if (a === 'granted') setCalendars(await writableCalendars().catch(() => []));
      });
    check();
    // They may allow it in the phone's settings and come back.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [supported]);

  const allow = async () => {
    const a = await requestCalendarAccess();
    setAccess(a);
    if (a === 'granted') setCalendars(await writableCalendars().catch(() => []));
  };

  const names = calendars.map((c) => label(c, calendars));
  const chosen = calendars.find((c) => c.id === calendarId);

  return (
    <Section title="Reminders and calendar">
      <AppText tone="muted">
        Reminders for work tasks, and time off planned ahead (filled into your time card and
        reminded the work day before).
      </AppText>
      <Button
        label={count ? `Reminders and time off (${count})` : 'Reminders and time off'}
        onPress={() => router.push('/plans')}
      />
      {supported ? (
        <Labeled
          label="Link my calendar"
          note="Google and Outlook calendars work when their account is signed in on this phone. Reading events is only to add them here; nothing leaves your phone.">
          {access === 'granted' ? (
            calendars.length ? (
              <>
                <AppText variant="caption" tone="muted">
                  Add reminders and time off to:
                </AppText>
                <ChoiceChips
                  label="Calendar to add reminders and time off to"
                  clearable={false}
                  options={[NONE, ...names]}
                  value={chosen ? label(chosen, calendars) : NONE}
                  onChange={(name) =>
                    update({
                      calendarId: calendars.find((c) => label(c, calendars) === name)?.id ?? '',
                    })
                  }
                />
              </>
            ) : (
              <AppText tone="muted">
                No calendars on this phone can be added to. Sign in to Google or Outlook in the
                phone&apos;s settings (Accounts) and turn on calendar sync.
              </AppText>
            )
          ) : access === 'denied' ? (
            <View style={styles.block}>
              <AppText tone="warn">Calendar access is off for Punch&apos;d.</AppText>
              <Button label="Open app settings" onPress={() => openAppSettings()} />
            </View>
          ) : access ? (
            <Button variant="primary" label="Allow calendar access" onPress={() => void allow()} />
          ) : null}
        </Labeled>
      ) : (
        <AppText variant="caption" tone="muted">
          Linking your Google or Outlook calendar works in the Android app. On the web, reminders
          show on the Week screen while the app is open.
        </AppText>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
});
