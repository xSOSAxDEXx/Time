import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { newId } from '@/components/BillsEditor';
import { Button } from '@/components/Button';
import { DateField } from '@/components/DateField';
import { NumberField } from '@/components/NumberField';
import { Screen } from '@/components/Screen';
import { Section } from '@/components/Section';
import { useSoftConfirm } from '@/hooks/useSoftConfirm';
import { useToday } from '@/hooks/useToday';
import { useSettings, type PaySummary } from '@/store/settings';
import { formatShortDate, fromKey } from '@/timecard/dates';
import { financeFromSummary, ratesFromSummary, summaryTotals } from '@/timecard/money';
import { formatMoney } from '@/timecard/pay';
import { radius, space, useTheme } from '@/theme';

type Field = Exclude<keyof PaySummary, 'asOf'>;

/** Each box, grouped as a pay summary lists them. */
const GROUPS: { title: string; fields: [Field, string, string?][] }[] = [
  {
    title: 'Earnings',
    fields: [
      ['gross', 'Gross pay', 'Everything: regular, overtime, bonus, paid time off'],
      ['regularPay', 'Regular pay', 'For your hourly rate (optional)'],
      ['hours', 'Regular hours'],
    ],
  },
  {
    title: 'Taxes',
    fields: [
      ['federal', 'Federal income tax'],
      ['state', 'State income tax'],
      ['local', 'Local or city tax'],
      ['socialSecurity', 'Social Security'],
      ['medicare', 'Medicare'],
    ],
  },
  {
    title: 'Deductions',
    fields: [
      ['retirement', 'Your 401(k)', 'Before tax (traditional)'],
      ['otherPretax', 'Other before-tax', 'Health, dental, vision, HSA'],
      ['afterTax', 'After-tax deductions', 'Roth 401(k), life insurance, anything else'],
    ],
  },
  {
    title: 'Paid by the company',
    fields: [['match', 'Company 401(k) match', 'Optional. Not part of your pay']],
  },
];

const blank = (asOf: string): PaySummary => ({
  asOf,
  gross: 0,
  hours: 0,
  regularPay: 0,
  federal: 0,
  state: 0,
  local: 0,
  socialSecurity: 0,
  medicare: 0,
  retirement: 0,
  otherPretax: 0,
  afterTax: 0,
  match: 0,
});

const withYear = (key: string) => `${formatShortDate(key)}, ${fromKey(key).getFullYear()}`;

/**
 * The year-to-date totals from a work pay summary (owner request, 2 Dec
 * 2026), typed in. Saving can also fill in the hourly rate, taxes, 401(k)
 * and match in Settings from them; the Money tab's Year view shows them.
 */
export default function PaySummaryScreen() {
  const { colors } = useTheme();
  const today = useToday();
  const saved = useSettings((s) => s.finance.paySummary);
  const [draft, setDraft] = useState<PaySummary>(saved ?? blank(today));
  const [done, setDone] = useState('');
  const { armed, confirm } = useSoftConfirm();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

  const rates = ratesFromSummary(draft);
  const totals = summaryTotals(draft);
  const ready = draft.gross > 0;
  const card = [styles.card, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }];

  const save = (fill: boolean) => {
    const { finance, update } = useSettings.getState();
    if (fill) {
      update({
        finance: financeFromSummary(finance, draft, newId),
        ...(rates.hourlyRate != null ? { hourlyRate: rates.hourlyRate } : {}),
      });
      setDone('Saved, and your rates in Settings are filled in.');
    } else {
      update({ finance: { ...finance, paySummary: draft } });
      setDone('Saved.');
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <AppText variant="title" accessibilityRole="header">
        Pay summary
      </AppText>
      <AppText tone="muted">
        Copy the year-to-date totals from your pay summary or latest pay stub. Leave a box at 0 if
        it isn&apos;t on yours. Kept on this device, and in your backups.
      </AppText>

      <View style={styles.row}>
        <AppText style={styles.grow}>Totals through {withYear(draft.asOf)}</AppText>
        <DateField
          label="The day the pay summary runs to"
          buttonLabel="Change"
          value={draft.asOf}
          onChange={(asOf) => setDraft({ ...draft, asOf })}
        />
      </View>

      {GROUPS.map((g) => (
        <Section key={g.title} title={g.title}>
          {g.fields.map(([key, label, note]) => (
            <View key={key} style={styles.row}>
              <View style={styles.grow}>
                <AppText>{label}</AppText>
                {note ? (
                  <AppText variant="caption" tone="muted">
                    {note}
                  </AppText>
                ) : null}
              </View>
              <View style={styles.amount}>
                <NumberField
                  label={label}
                  unit={key === 'hours' ? 'hours' : 'dollars'}
                  max={key === 'hours' ? 10_000 : 10_000_000}
                  value={draft[key]}
                  onChange={(v) => setDraft({ ...draft, [key]: v })}
                />
              </View>
            </View>
          ))}
        </Section>
      ))}

      {ready ? (
        <View style={card}>
          <AppText variant="bodyStrong">From these totals</AppText>
          <Line label="Take-home pay" value={formatMoney(totals.takeHome)} />
          {draft.match > 0 ? (
            <Line label="Into your 401(k), with the match" value={formatMoney(totals.into401k)} />
          ) : null}
          <AppText variant="label">Fills in Settings with</AppText>
          {rates.hourlyRate != null ? (
            <Line label="Hourly rate" value={formatMoney(rates.hourlyRate)} />
          ) : null}
          <Line label="Federal income tax" value={`${rates.federalPct}%`} />
          {rates.statePct ? <Line label="State income tax" value={`${rates.statePct}%`} /> : null}
          {rates.localPct ? <Line label="Local or city tax" value={`${rates.localPct}%`} /> : null}
          {rates.ficaPct != null ? (
            <Line label="Social Security + Medicare" value={`${rates.ficaPct}%`} />
          ) : null}
          {draft.retirement > 0 ? (
            <Line label="401(k), before tax" value={`${rates.retirementPct}% of pay`} />
          ) : null}
          {draft.match > 0 ? (
            <Line label="Company 401(k) match" value={`${rates.matchPct}% of pay`} />
          ) : null}
          <AppText variant="caption" tone="muted">
            Income taxes are worked out on pay after your before-tax deductions, the 401(k) and
            match on all your pay. Health and other deductions stay as you set them in Settings. If
            your 401(k) is a set % of base pay, you can put that exact % in Settings instead.
          </AppText>
        </View>
      ) : (
        <AppText tone="muted">Enter your gross pay to see what it works out to.</AppText>
      )}

      {done ? (
        <AppText tone="good" accessibilityLiveRegion="polite">
          {done}
        </AppText>
      ) : null}
      <Button
        variant="primary"
        label="Save and fill in my settings"
        disabled={!ready}
        onPress={() => save(true)}
      />
      <Button label="Just save it" disabled={!ready} onPress={() => save(false)} />
      {saved ? (
        <Button
          variant="quiet"
          label={armed === 'remove' ? 'Tap again to remove it' : 'Remove pay summary'}
          accessibilityHint="Your rates in Settings stay as they are. Tap twice."
          onPress={() =>
            confirm('remove', () => {
              const { finance, update } = useSettings.getState();
              update({ finance: { ...finance, paySummary: null } });
              setDraft(blank(today));
              setDone('Removed.');
            })
          }
        />
      ) : null}
      <Button label="Done" onPress={close} />
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.row}>
      <AppText style={styles.grow}>{label}</AppText>
      <AppText variant="number">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  amount: { width: 130 },
});
