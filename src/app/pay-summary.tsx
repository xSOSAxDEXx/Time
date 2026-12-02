import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { pickStatementText } from '@/backup/fileIO';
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
import { formatMoney, formatRate, mergeEarlierRates } from '@/timecard/pay';
import { parsePayStatements } from '@/timecard/payStatements';
import { radius, space, useTheme } from '@/theme';

type Field = Exclude<keyof PaySummary, 'asOf' | 'earlierRates'>;

/** Each box, grouped as a pay summary lists them. */
const GROUPS: { title: string; fields: [Field, string, string?][] }[] = [
  {
    title: 'Earnings',
    fields: [
      ['gross', 'Gross pay', 'Everything: regular, overtime, bonus, paid time off'],
      ['regularPay', 'Regular pay', 'For your hourly rate (optional)'],
      ['hours', 'Regular hours'],
      ['rate', 'Pay rate now', 'Dollars an hour, from your latest pay stub (optional)'],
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
  rate: 0,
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

/** "Your pay rate changed twice: $20.00 until Jan 3, 2030, …, then $22.50." */
function rateNote(s: PaySummary): string {
  const earlier = s.earlierRates ?? [];
  if (!earlier.length) return '';
  const times =
    earlier.length === 1 ? 'once' : earlier.length === 2 ? 'twice' : `${earlier.length} times`;
  const list = earlier.map((e) => `${formatRate(e.rate)} until ${withYear(e.until)}`).join(', ');
  return `Your pay rate changed ${times}: ${list}, then ${formatRate(s.rate)}.`;
}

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
  const [problem, setProblem] = useState('');
  const { armed, confirm } = useSoftConfirm();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

  const rates = ratesFromSummary(draft);
  const totals = summaryTotals(draft);
  const ready = draft.gross > 0;
  const card = [styles.card, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }];

  // One row per paycheck: added up and saved in one go.
  const importFile = async () => {
    let text: string | null;
    try {
      text = await pickStatementText();
    } catch {
      setProblem("That file couldn't be opened. Please try again.");
      return;
    }
    if (text == null) return;
    const r = parsePayStatements(text);
    if (!r.ok) {
      setProblem(r.message);
      setDone('');
      return;
    }
    const { finance, update } = useSettings.getState();
    update({ finance: { ...finance, paySummary: r.summary } });
    setDraft(r.summary);
    setProblem('');
    const take = summaryTotals(r.summary).takeHome;
    const checks = [
      `Read ${r.paychecks} ${r.paychecks === 1 ? 'paycheck' : 'paychecks'}, ${withYear(r.first)} to ${withYear(r.last)}, and saved the totals.`,
      r.netPay != null
        ? Math.abs(r.netPay - take) < 0.05
          ? `Their net pay adds up to ${formatMoney(r.netPay)}, which matches.`
          : `Their net pay adds up to ${formatMoney(r.netPay)}, but the totals give ${formatMoney(take)}: a column may be missing.`
        : '',
      rateNote(r.summary),
      r.otherYears ? `Left out ${r.otherYears} from an earlier year.` : '',
      r.unreadable
        ? `${r.unreadable} ${r.unreadable === 1 ? "row couldn't" : "rows couldn't"} be read.`
        : '',
      'Tap "Save and fill in my settings" to use the rates.',
    ];
    setDone(checks.filter(Boolean).join(' '));
  };

  const save = (fill: boolean) => {
    const { finance, update } = useSettings.getState();
    if (fill) {
      update({
        finance: financeFromSummary(finance, draft, newId),
        ...(rates.hourlyRate != null ? { hourlyRate: rates.hourlyRate } : {}),
        ...(draft.earlierRates
          ? {
              earlierRates: mergeEarlierRates(
                useSettings.getState().earlierRates ?? [],
                draft.earlierRates,
              ),
            }
          : {}),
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
      <Button label="Import pay statements (CSV)" onPress={() => void importFile()} />
      <AppText variant="caption" tone="muted">
        A spreadsheet saved as CSV with a row per paycheck: Pay Date and Gross Pay, plus any of Pay
        Rate, Regular Pay, Regular Hours, Federal Tax, State Tax, Local Tax, Social Security,
        Medicare, 401(k), Other Pre-Tax, After-Tax, Company Match and Net Pay. The latest
        year&apos;s paychecks are added up; the latest pay rate is your rate now.
      </AppText>
      {problem ? (
        <AppText tone="bad" accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      ) : null}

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
            <Line label="Hourly rate now" value={formatRate(rates.hourlyRate)} />
          ) : null}
          {(draft.earlierRates ?? []).map((e) => (
            <Line
              key={e.until}
              label={`Earlier rate, until ${withYear(e.until)}`}
              value={formatRate(e.rate)}
            />
          ))}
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
