import { StyleSheet, View } from 'react-native';

import { useToday } from '@/hooks/useToday';
import { useSettings } from '@/store/settings';
import { addDays, formatShortDate, fromKey } from '@/timecard/dates';
import { formatRate, type EarlierRate } from '@/timecard/pay';
import { radius, space, useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { DateField } from './DateField';
import { NumberField } from './NumberField';

const NO_RATES: EarlierRate[] = [];
const withYear = (key: string) => `${formatShortDate(key)}, ${fromKey(key).getFullYear()}`;
const sorted = (rates: EarlierRate[]) => [...rates].sort((a, b) => (a.until < b.until ? -1 : 1));

/**
 * Settings → Pay: rates paid before the one now (owner request, 2 Dec
 * 2026), each up to and including a day, so past days are estimated at
 * what was paid then. Importing pay statements fills them in.
 */
export function EarlierRates() {
  const { colors } = useTheme();
  const today = useToday();
  const rates = useSettings((s) => s.earlierRates) ?? NO_RATES;
  const now = useSettings((s) => s.hourlyRate);
  const set = (earlierRates: EarlierRate[]) =>
    useSettings.getState().update({ earlierRates: sorted(earlierRates) });
  const card = [styles.item, { borderColor: colors.border, backgroundColor: colors.surfaceSoft }];

  const add = () => {
    // Before the earliest one there, else up to yesterday, at the rate now.
    const until = rates.length ? addDays(rates[0].until, -1) : addDays(today, -1);
    set([...rates, { until, rate: rates.length ? rates[0].rate : (now ?? 0) }]);
  };

  return (
    <View style={styles.wrap}>
      <AppText variant="label">Earlier pay rates</AppText>
      <AppText variant="caption" tone="muted">
        {rates.length
          ? `Days up to each date are paid at that rate; after the last one, ${now ? formatRate(now) : 'the rate above'}.`
          : 'Had a raise this year? Add the rate you were paid before and the last day you were paid it, so earlier weeks are estimated at what you really made. Importing pay statements fills these in.'}
      </AppText>
      {rates.map((r, i) => (
        <View key={r.until} style={card}>
          <View style={styles.row}>
            <AppText style={styles.grow}>Paid until {withYear(r.until)}</AppText>
            <DateField
              label={`Last day paid ${formatRate(r.rate)}`}
              buttonLabel="Change"
              value={r.until}
              onChange={(until) => {
                if (rates.some((x) => x.until === until)) return;
                set(rates.map((x, j) => (j === i ? { ...x, until } : x)));
              }}
            />
          </View>
          <View style={styles.row}>
            <AppText style={styles.grow}>Rate ($ an hour)</AppText>
            <View style={styles.amount}>
              <NumberField
                label={`Pay rate until ${withYear(r.until)}`}
                unit="dollars"
                max={10_000}
                value={r.rate}
                onChange={(rate) => {
                  if (rate > 0) set(rates.map((x, j) => (j === i ? { ...x, rate } : x)));
                }}
              />
            </View>
          </View>
          <Button
            variant="quiet"
            label="Remove"
            accessibilityLabel={`Remove the rate until ${withYear(r.until)}`}
            onPress={() => set(rates.filter((_, j) => j !== i))}
          />
        </View>
      ))}
      <Button label="+ Add an earlier rate" onPress={add} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  item: { gap: space.sm, padding: space.sm, borderRadius: radius.md, borderWidth: 1 },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  grow: { flex: 1 },
  amount: { width: 120 },
});
