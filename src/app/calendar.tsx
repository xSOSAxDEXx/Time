import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { looksLikeTimeOff, planFromEvent, type CalendarEvent } from '@/calendar/convert';
import {
  calendarSupported,
  getCalendarAccess,
  requestCalendarAccess,
  upcomingEvents,
  type CalendarAccess,
} from '@/calendar/phone';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { openAppSettings } from '@/notifications/scheduler';
import { useSettings } from '@/store/settings';
import { clockTimeOf, clockToHours, formatClock, toKey } from '@/timecard/dates';
import { planDates, type Plan, type PlanKind } from '@/timecard/plans';
import { radius, space, useTheme } from '@/theme';

/** "Thu, Jan 10 · 9:30 AM" or "Thu, Jan 10 – Fri, Jan 11 · All day". */
function when(e: CalendarEvent): string {
  const d = planFromEvent(e, 'timeOff', []);
  const dates = planDates({ ...d, id: '' } as Plan);
  return `${dates} · ${e.allDay ? 'All day' : formatClock(clockToHours(clockTimeOf(e.start))!)}`;
}

/**
 * Upcoming events from the phone's calendars (Google, Outlook or the
 * phone's own), to turn into a reminder or time off (Android; CLAUDE.md
 * §3.15). Nothing is saved until the editor's Save.
 */
export default function CalendarScreen() {
  const { colors } = useTheme();
  const timeOffTypes = useSettings((s) => s.timeOffTypes);
  const [access, setAccess] = useState<CalendarAccess | null>(null);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState('');
  const close = () => (router.canGoBack() ? router.back() : router.replace('/plans'));

  const load = async () => {
    setError('');
    try {
      setEvents(await upcomingEvents());
    } catch {
      setError("Couldn't read your calendar.");
    }
  };

  useEffect(() => {
    if (!calendarSupported()) return;
    void getCalendarAccess().then((a) => {
      setAccess(a);
      if (a === 'granted') void load();
    });
  }, []);

  const allow = async () => {
    const a = await requestCalendarAccess();
    setAccess(a);
    if (a === 'granted') void load();
  };

  const use = (e: CalendarEvent, kind: PlanKind) => {
    const p = planFromEvent(e, kind, timeOffTypes);
    router.push({
      pathname: '/plan/[id]',
      params: {
        id: 'new',
        kind,
        title: p.title,
        date: p.date,
        ...(p.endDate ? { endDate: p.endDate } : {}),
        ...(p.time ? { time: p.time } : {}),
      },
    });
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <AppText variant="title" accessibilityRole="header">
        Add from my calendar
      </AppText>
      {!calendarSupported() ? (
        <AppText tone="muted">
          Reading your calendar works in the Android app. A browser can&apos;t reach it.
        </AppText>
      ) : access === 'granted' ? (
        <AppText tone="muted">
          The next 60 days from the calendars on this phone, including Google and Outlook accounts
          signed in on it. Pick one to be reminded or to log it as time off.
        </AppText>
      ) : access ? (
        <View style={styles.block}>
          <AppText>
            Punch&apos;d can read the calendars on this phone (including Google and Outlook) to turn
            an event into a reminder or time off. Nothing leaves your phone.
          </AppText>
          {access === 'denied' ? (
            <>
              <AppText tone="warn">Calendar access is off for Punch&apos;d.</AppText>
              <Button label="Open app settings" onPress={() => void openAppSettings()} />
            </>
          ) : (
            <Button variant="primary" label="Allow calendar access" onPress={() => void allow()} />
          )}
        </View>
      ) : null}

      {error ? <AppText tone="bad">{error}</AppText> : null}

      {events && !events.length ? (
        <AppText tone="muted">Nothing on your calendar in the next 60 days.</AppText>
      ) : null}
      {events?.map((e) => {
        const timeOff = looksLikeTimeOff(e, timeOffTypes);
        return (
          <View
            key={`${e.id}-${toKey(e.start)}`}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <AppText variant="bodyStrong">{e.title}</AppText>
            <AppText variant="caption" tone="muted">
              {when(e)}
              {e.calendar ? ` · ${e.calendar}` : ''}
            </AppText>
            <View style={styles.row}>
              <Button
                grow
                variant={timeOff ? 'quiet' : 'primary'}
                label="Remind me"
                accessibilityLabel={`Remind me about ${e.title}`}
                onPress={() => use(e, 'task')}
              />
              <Button
                grow
                variant={timeOff ? 'primary' : 'quiet'}
                label="Time off"
                accessibilityLabel={`Log ${e.title} as time off`}
                onPress={() => use(e, 'timeOff')}
              />
            </View>
          </View>
        );
      })}
      <Button label="Done" onPress={close} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  card: { gap: space.xs, padding: space.md, borderRadius: radius.lg, borderWidth: 1 },
});
