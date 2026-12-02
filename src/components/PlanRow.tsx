import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { planDates, planName, planWhen, type Plan } from '@/timecard/plans';
import { MIN_TAP, radius, space, useTheme } from '@/theme';

import { AppText } from './AppText';

/** One reminder or planned time off in a list; tap to change it. */
export function PlanRow({ plan, requiredHours }: { plan: Plan; requiredHours: number }) {
  const { colors } = useTheme();
  const name = planName(plan);
  const when = `${planDates(plan)} · ${planWhen(plan, requiredHours)}`;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${plan.kind === 'timeOff' ? 'Time off' : 'Reminder'}: ${name}, ${when}`}
      accessibilityHint="Opens it to change or remove"
      style={({ pressed }) => [
        styles.row,
        { borderColor: colors.border, backgroundColor: colors.surface },
        pressed && styles.pressed,
      ]}>
      <View
        style={[
          styles.dot,
          { backgroundColor: plan.kind === 'timeOff' ? colors.good : colors.accent },
        ]}
      />
      <View style={styles.text}>
        <AppText variant="bodyStrong">{name}</AppText>
        <AppText variant="caption" tone="muted">
          {plan.kind === 'timeOff' ? 'Time off · ' : ''}
          {when}
        </AppText>
      </View>
      <AppText tone="muted" accessibilityElementsHidden importantForAccessibility="no">
        ›
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TAP,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
});
