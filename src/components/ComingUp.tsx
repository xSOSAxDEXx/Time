import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useSettings } from '@/store/settings';
import { addDays } from '@/timecard/dates';
import { upcomingPlans } from '@/timecard/plans';
import { radius, space, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { PlanRow } from './PlanRow';

/** How far ahead the Week screen shows reminders. */
const AHEAD_DAYS = 7;
const MAX_SHOWN = 3;

/**
 * Reminders and time off in the next week, on the Week screen (CLAUDE.md
 * §3.15). With nothing soon, just a way in to the list. On the web this is
 * the reminder, since a closed page can't notify.
 */
export function ComingUp({ today, place }: { today: string; place: 'top' | 'bottom' }) {
  const { colors } = useTheme();
  const plans = useSettings((s) => s.plans);
  const requiredHours = useSettings((s) => s.requiredHours);
  const all = upcomingPlans(plans, today);
  const soon = all.filter((p) => p.date <= addDays(today, AHEAD_DAYS));
  const open = () => router.push('/plans');

  // Something soon: a card at the top. Nothing soon: a link at the bottom.
  if ((place === 'top') !== soon.length > 0) return null;
  if (!soon.length) {
    return (
      <Button
        variant="quiet"
        label={all.length ? `Reminders and time off (${all.length})` : 'Add a reminder or time off'}
        onPress={open}
      />
    );
  }
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }]}>
      <AppText variant="bodyStrong" accessibilityRole="header">
        Coming up
      </AppText>
      {soon.slice(0, MAX_SHOWN).map((p) => (
        <PlanRow key={p.id} plan={p} requiredHours={requiredHours} />
      ))}
      <Button
        variant="quiet"
        label={all.length > MAX_SHOWN ? `See all ${all.length}` : 'Reminders and time off'}
        onPress={open}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1 },
});
