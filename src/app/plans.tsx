import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { calendarSupported } from '@/calendar/phone';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { CalendarIcon } from '@/components/icons';
import { PlanRow } from '@/components/PlanRow';
import { Screen } from '@/components/Screen';
import { useToday } from '@/hooks/useToday';
import { useSettings } from '@/store/settings';
import { upcomingPlans } from '@/timecard/plans';
import { space, useTheme } from '@/theme';

/** Reminders for work tasks and planned time off, soonest first (CLAUDE.md §3.15). */
export default function PlansScreen() {
  const { colors } = useTheme();
  const plans = useSettings((s) => s.plans);
  const requiredHours = useSettings((s) => s.requiredHours);
  const today = useToday();
  const list = upcomingPlans(plans, today);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const add = (kind: 'task' | 'timeOff') =>
    router.push({ pathname: '/plan/[id]', params: { id: 'new', kind } });

  return (
    <Screen edges={['top', 'bottom']}>
      <AppText variant="title" accessibilityRole="header">
        Reminders and time off
      </AppText>
      <AppText tone="muted">
        Work tasks remind you on the day. Time off is filled into your time card and reminds you the
        work day before.
      </AppText>
      <View style={styles.row}>
        <Button grow variant="primary" label="Add a work task" onPress={() => add('task')} />
        <Button grow variant="primary" label="Add time off" onPress={() => add('timeOff')} />
      </View>
      {calendarSupported() ? (
        <Button label="Add from my calendar" onPress={() => router.push('/calendar')} />
      ) : null}
      {list.length ? (
        <View style={styles.list}>
          {list.map((p) => (
            <PlanRow key={p.id} plan={p} requiredHours={requiredHours} />
          ))}
        </View>
      ) : (
        <EmptyState
          icon={<CalendarIcon color={colors.accent} />}
          title="Nothing coming up"
          body="Add a training, a deadline or days off, and Punch'd will remind you."
        />
      )}
      {!calendarSupported() ? (
        <AppText variant="caption" tone="muted">
          On the web, reminders show on the Week screen while the app is open; a closed page
          can&apos;t notify.
        </AppText>
      ) : null}
      <Button label="Done" onPress={close} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  list: { gap: space.sm },
});
