import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { ColumnChart, type ChartBar } from '@/components/ColumnChart';
import { EmptyState } from '@/components/EmptyState';
import { MoneyStatement } from '@/components/MoneyStatement';
import { partnerName } from '@/components/PartnerSection';
import { DollarIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { useHydrated } from '@/hooks/useHydrated';
import { usePayRule } from '@/hooks/usePayRule';
import { useTimeCard } from '@/hooks/useTimeCard';
import { useToday } from '@/hooks/useToday';
import { useEntries } from '@/store/entries';
import { DEFAULT_PARTNER, useSettings, type SavingsAccount } from '@/store/settings';
import { useSpending } from '@/store/spending';
import { addDays, formatShortDate, fromKey, mondayOf } from '@/timecard/dates';
import {
  accountsNow,
  expectedSpending,
  firstLoggedDay,
  formatDollars,
  MONEY_NOTE,
  summaryTotals,
  totalMoney,
  yearMoney,
  type MonthMoney,
} from '@/timecard/money';
import { formatMoney, ratesBetween, showsPay } from '@/timecard/pay';
import { radius, space, useTheme, WIDE_BREAKPOINT } from '@/theme';

/** A stable empty list, for settings saved before savings existed. */
const NO_ACCOUNTS: SavingsAccount[] = [];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const VIEWS = ['Month', 'Year'];

/**
 * Money (CLAUDE.md §3.12–3.13; redone 2 Dec 2026 at the owner's request):
 * a month or a year at a time, with a line-by-line statement of where the
 * pay went (taxes, deductions, savings, bills, gas, spending) and what's
 * left; savings balances, spending by category, and each month of the year.
 */
export default function MoneyScreen() {
  const { colors } = useTheme();
  const today = useToday();
  const thisYear = fromKey(today).getFullYear();
  const thisMonth = fromKey(today).getMonth();
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState(thisMonth);
  const [view, setView] = useState<'Month' | 'Year'>('Month');
  const entriesReady = useHydrated(useEntries);
  const settingsReady = useHydrated(useSettings);
  const spendingReady = useHydrated(useSpending);
  const ready = entriesReady && settingsReady && spendingReady;
  const rule = usePayRule();
  const finance = useSettings((s) => s.finance);
  const driving = useSettings((s) => s.driving);
  const partner = useSettings((s) => s.partner) ?? DEFAULT_PARTNER;
  const purchases = useSpending((s) => s.purchases);
  const allEntries = useEntries((s) => s.entries);
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= WIDE_BREAKPOINT;
  const c = colors.chart;
  const savings = finance.savings ?? NO_ACCOUNTS;

  // Whole weeks either side of the year, so overtime adds up by week.
  const { entries } = useTimeCard(mondayOf(`${year}-01-01`), addDays(mondayOf(`${year}-12-31`), 6));
  const first = useMemo(() => firstLoggedDay(allEntries), [allEntries]);
  const months = useMemo(
    () => yearMoney(entries, year, today, rule, finance, driving, first, partner, purchases),
    [entries, year, today, rule, finance, driving, first, partner, purchases],
  );
  const expect = useMemo(() => expectedSpending(purchases), [purchases]);
  // Account balances run from the earliest balance day to today.
  const earliest = savings.reduce((min, a) => (a.asOf < min ? a.asOf : min), today);
  const sinceBalances = useTimeCard(mondayOf(earliest), addDays(mondayOf(today), 6)).entries;
  const balances = useMemo(
    () => accountsNow(savings, sinceBalances, today, rule, finance, purchases, first),
    [savings, sinceBalances, today, rule, finance, purchases, first],
  );

  if (!ready) return <Screen>{null}</Screen>;

  if (!showsPay(rule)) {
    return (
      <Screen>
        <AppText variant="display" accessibilityRole="header">
          Money
        </AppText>
        <EmptyState
          icon={<DollarIcon color={colors.accent} size={32} />}
          title="Add your hourly rate"
          body="Money works from your pay estimate. Set an hourly rate in Settings → Pay, then add taxes, deductions and bills under Finance and bills."
          action={{ label: 'Go to Settings', onPress: () => router.navigate('/settings') }}
        />
      </Screen>
    );
  }

  const year_ = totalMoney(months);
  const picked: MonthMoney | null = view === 'Month' ? months[month] : null;
  const shown = view === 'Month' ? picked?.money : months.some((m) => m.money) ? year_.money : null;
  const shownDriving = view === 'Month' ? (picked?.driving ?? null) : year_.driving;
  const partOfMonth = picked && picked.money && picked.share < 0.999;
  // What was really bought (not the expected part).
  const bought = shown ? shown.spending - shown.expected + shown.cardGas : 0;
  const summary =
    view === 'Year' && finance.paySummary && finance.paySummary.asOf.startsWith(String(year))
      ? finance.paySummary
      : null;
  const summed = summary ? summaryTotals(summary) : null;
  const periodName =
    view === 'Month'
      ? `${MONTHS[month]} ${year}${partOfMonth ? (year === thisYear && month === thisMonth ? ' so far' : ' (from your first day)') : ''}`
      : `${year}${year === thisYear ? ' so far' : ''}`;

  const atLatest = view === 'Month' ? year === thisYear && month >= thisMonth : year >= thisYear;
  const step = (by: number) => {
    if (view === 'Year') return setYear(year + by);
    const m = month + by;
    if (m < 0) {
      setYear(year - 1);
      setMonth(11);
    } else if (m > 11) {
      setYear(year + 1);
      setMonth(0);
    } else setMonth(m);
  };
  const openMonth = (i: number) => {
    setMonth(i);
    setView('Month');
  };

  const bars: ChartBar[] = months.map((m, i) => {
    const money = m.money;
    const short = MONTHS[i].slice(0, 3);
    if (!money) {
      return {
        key: m.month,
        label: short,
        segments: [],
        title: `${MONTHS[i]} ${year}`,
        note: 'Nothing to count',
        rows: [],
      };
    }
    // Everything coming in, split by where it went. A short month shows the gap.
    let room = Math.max(0, money.takeHome + money.partnerTakeHome);
    const take = (n: number) => {
      const t = Math.min(room, Math.max(0, n));
      room -= t;
      return t;
    };
    const saved = take(money.saved);
    const bills = take(money.bills + money.partnerBills + money.gas);
    const spent = take(money.spending);
    return {
      key: m.month,
      label: short,
      segments: [
        { value: Math.max(0, money.leftOver), color: c.remote },
        { value: spent, color: c.spending },
        { value: bills, color: c.onSite },
        { value: saved, color: c.saved },
        { value: money.deductions, color: c.other },
        { value: money.taxes, color: c.timeOff },
      ],
      title: `${MONTHS[i]} ${year}${m.share < 0.999 ? ' (part)' : ''}`,
      rows: [
        { label: 'Gross pay', value: formatMoney(money.gross) },
        { label: 'Taxes', value: formatMoney(money.taxes), color: c.timeOff },
        { label: 'Deductions', value: formatMoney(money.deductions), color: c.other },
        { label: 'Saved', value: formatMoney(money.saved), color: c.saved },
        {
          label: 'Bills and gas',
          value: formatMoney(money.bills + money.partnerBills + money.gas),
          color: c.onSite,
        },
        { label: 'Spending', value: formatMoney(money.spending), color: c.spending },
      ],
      footer:
        money.leftOver >= 0
          ? `Left over ${formatMoney(money.leftOver)}`
          : `Short by ${formatMoney(-money.leftOver)}`,
    };
  });

  const totalSaved = balances.reduce((s, a) => s + a.balance, 0);
  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }];
  const who = partnerName(partner);

  return (
    <Screen wide={wide}>
      <AppText variant="display" accessibilityRole="header">
        Money
      </AppText>

      <View style={styles.controls}>
        <ChoiceChips
          label="Show a month or the year"
          clearable={false}
          options={VIEWS}
          value={view}
          onChange={(v) => setView(v === 'Year' ? 'Year' : 'Month')}
        />
        <View style={styles.stepper}>
          <Button
            label="‹"
            accessibilityLabel={view === 'Month' ? 'Previous month' : 'Previous year'}
            onPress={() => step(-1)}
          />
          <AppText
            variant="title"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={styles.stepText}>
            {view === 'Month' ? `${MONTHS[month].slice(0, 3)} ${year}` : year}
          </AppText>
          <Button
            label="›"
            accessibilityLabel={view === 'Month' ? 'Next month' : 'Next year'}
            disabled={atLatest}
            onPress={() => step(1)}
          />
        </View>
      </View>

      <View style={card}>
        <AppText variant="title" accessibilityRole="header">
          Where your pay went
        </AppText>
        <AppText variant="caption" tone="muted">
          {periodName}
          {partOfMonth
            ? ` · ${Math.round(picked!.share * new Date(year, month + 1, 0).getDate())} of ${new Date(year, month + 1, 0).getDate()} days counted, so bills and fixed amounts are that share`
            : ''}
        </AppText>
        {shown ? (
          <MoneyStatement
            money={shown}
            driving={shownDriving}
            finance={finance}
            partner={partner}
            rates={ratesBetween(
              rule,
              view === 'Month' ? picked!.first : `${year}-01-01`,
              view === 'Month'
                ? picked!.last < today
                  ? picked!.last
                  : today
                : `${year}-12-31` < today
                  ? `${year}-12-31`
                  : today,
            )}
            reimbursement={shownDriving?.reimbursement ?? null}
            gasSet={!!driving.mpg && driving.gasPrice != null}
          />
        ) : null}
        {shown && expect && shown.expected + shown.expectedGas > 0.004 ? (
          <AppText variant="caption" tone="muted">
            Includes {formatMoney(shown.expected + shown.expectedGas)} of expected spending for the
            days after {formatShortDate(expect.through)}, your last statement day: what you usually
            spend in each category, from your last {expect.months}{' '}
            {expect.months === 1 ? 'month' : 'months'} of statements. Import the next statement and
            it&apos;s replaced with what you really spent.
          </AppText>
        ) : null}
        {shown ? null : (
          <AppText tone="muted">
            {first
              ? `Nothing to count in ${view === 'Month' ? MONTHS[month] : 'this year'}: it's before your first logged day or still to come.`
              : 'Log a day to see your money.'}
          </AppText>
        )}
      </View>

      {summary && summed ? (
        <View style={card}>
          <View style={styles.headRow}>
            <AppText variant="title" accessibilityRole="header" style={styles.grow}>
              Your pay summary
            </AppText>
            <Button label="Update" onPress={() => router.push('/pay-summary')} />
          </View>
          <AppText variant="caption" tone="muted">
            The real totals from work, through {formatShortDate(summary.asOf)}: bonus, paid time off
            and all. The statement above is the estimate from your hours.
          </AppText>
          {(
            [
              ['Gross pay', summary.gross, false],
              ['Taxes', -summed.taxes, false],
              ['Your 401(k) and other deductions', -summed.deductions, false],
              ['Take-home pay', summed.takeHome, true],
            ] as const
          ).map(([label, n, strong]) => (
            <View
              key={label}
              accessible
              accessibilityLabel={`${label}: ${n < 0 ? 'minus ' : ''}${formatMoney(Math.abs(n))}`}
              style={styles.headRow}>
              <AppText variant={strong ? 'bodyStrong' : 'body'} style={styles.grow}>
                {label}
              </AppText>
              <AppText variant={strong ? 'number' : 'body'} tone={strong ? 'good' : undefined}>
                {n < 0 ? `− ${formatMoney(-n)}` : formatMoney(n)}
              </AppText>
            </View>
          ))}
          {summary.match > 0 ? (
            <AppText variant="caption" tone="muted">
              Into your 401(k): {formatMoney(summed.into401k)} ({formatMoney(summary.retirement)}{' '}
              from your pay + {formatMoney(summary.match)} company match).
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View style={card}>
        <View style={styles.headRow}>
          <AppText variant="title" accessibilityRole="header" style={styles.grow}>
            Accounts
          </AppText>
          <Button label={savings.length ? 'Edit' : 'Add'} onPress={() => router.push('/savings')} />
        </View>
        {balances.length ? (
          <>
            {balances.map(({ account: a, balance, added, billsPaid, cardPaid }) => (
              <View
                key={a.id}
                accessible
                accessibilityLabel={`${a.name}: about ${formatMoney(balance)}`}
                style={styles.row}>
                <View style={styles.grow}>
                  <AppText variant="bodyStrong">{a.name}</AppText>
                  <AppText variant="caption" tone="muted">
                    {a.unit === 'rest'
                      ? 'The rest of each paycheck'
                      : a.amount
                        ? a.unit === 'percent'
                          ? `${a.amount}% of each paycheck`
                          : `${formatMoney(a.amount)} each paycheck`
                        : 'Nothing from pay'}
                    {a.saved ? ' · savings' : ''}
                    {added > 0.004 || billsPaid > 0.004 || Math.abs(cardPaid) > 0.004
                      ? ` · ${formatMoney(a.balance)} on ${formatShortDate(a.asOf)}${added > 0.004 ? ` + about ${formatDollars(added)}` : ''}${billsPaid > 0.004 ? ` − about ${formatDollars(billsPaid)} bills` : ''}${Math.abs(cardPaid) > 0.004 ? ` − ${formatDollars(cardPaid)} card` : ''} since`
                      : ` · as of ${formatShortDate(a.asOf)}`}
                  </AppText>
                </View>
                <AppText variant="number">{formatMoney(balance)}</AppText>
              </View>
            ))}
            {balances.length > 1 ? (
              <View style={[styles.row, styles.sumRow, { borderColor: colors.border }]}>
                <AppText variant="bodyStrong" style={styles.grow}>
                  Total
                </AppText>
                <AppText variant="number">{formatMoney(totalSaved)}</AppText>
              </View>
            ) : null}
            <AppText variant="caption" tone="muted">
              Estimated today from the balances you entered, the pay logged since, and the bills and
              card paid from each. Update a balance to keep it true.
            </AppText>
          </>
        ) : (
          <AppText tone="muted">
            Add your accounts (checking, bills, savings) and how each paycheck is split between
            them, to keep an estimated balance of each.
          </AppText>
        )}
      </View>

      <View style={card}>
        <View style={styles.headRow}>
          <AppText variant="title" accessibilityRole="header" style={styles.grow}>
            Spending
          </AppText>
          <Button label="Add or import" onPress={() => router.push('/spending')} />
        </View>
        <AppText tone="muted">
          {purchases.length
            ? `${purchases.length} ${purchases.length === 1 ? 'purchase' : 'purchases'} logged. ${bought ? `${formatMoney(bought)} in ${periodName}, listed above under ${shown!.cardGas ? 'Gas and ' : ''}Other spending.` : `None in ${periodName}.`}`
            : 'Import a card statement (CSV) or add purchases by hand to see where the rest of your money goes.'}
        </AppText>
      </View>

      {months.some((m) => m.money) ? (
        <>
          <View style={card}>
            <ColumnChart
              title={`${year} by month`}
              unit="money"
              bars={bars}
              reference={0}
              allValues={wide}
              legend={[
                { label: 'Left over', color: c.remote },
                { label: 'Spending', color: c.spending },
                { label: 'Bills and gas', color: c.onSite },
                { label: 'Saved', color: c.saved },
                { label: 'Deductions', color: c.other },
                { label: 'Taxes', color: c.timeOff },
              ]}
            />
            <AppText variant="caption" tone="muted">
              Each column is the month&apos;s gross pay
              {partner.enabled ? ` plus ${who}'s take-home` : ''}.{' '}
              {Platform.OS === 'web' ? 'Hover over or tap' : 'Tap'} a column for its breakdown.
            </AppText>
          </View>

          <View style={card}>
            <AppText variant="title" accessibilityRole="header">
              Months
            </AppText>
            <View style={styles.tableHead}>
              <AppText variant="caption" tone="muted" style={styles.monthCol}>
                Month
              </AppText>
              {['Take-home', 'Saved', 'Left over'].map((h) => (
                <AppText key={h} variant="caption" tone="muted" style={styles.num}>
                  {h}
                </AppText>
              ))}
            </View>
            {months.map((m, i) =>
              m.money ? (
                <Pressable
                  key={m.month}
                  accessibilityRole="button"
                  accessibilityLabel={`${MONTHS[i]}: take-home ${formatDollars(m.money.takeHome)}, saved ${formatDollars(m.money.saved)}, left over ${formatDollars(m.money.leftOver)}`}
                  accessibilityHint="Shows this month"
                  onPress={() => openMonth(i)}
                  style={[
                    styles.tableRow,
                    { borderColor: colors.border },
                    view === 'Month' && i === month && { backgroundColor: colors.surfaceSoft },
                  ]}>
                  <AppText variant="bodyStrong" style={styles.monthCol}>
                    {MONTHS[i].slice(0, 3)}
                  </AppText>
                  <AppText variant="number" style={styles.num}>
                    {formatDollars(m.money.takeHome)}
                  </AppText>
                  <AppText variant="number" style={styles.num}>
                    {formatDollars(m.money.saved)}
                  </AppText>
                  <AppText
                    variant="number"
                    tone={m.money.leftOver < 0 ? 'bad' : 'primary'}
                    style={styles.num}>
                    {formatDollars(m.money.leftOver)}
                  </AppText>
                </Pressable>
              ) : null,
            )}
          </View>
        </>
      ) : null}

      <AppText variant="caption" tone="muted">
        {MONEY_NOTE} Bills, fixed deductions and per-paycheck amounts are spread evenly over the
        year; a month only partly counted (the current one, or the one you started in) gets that
        share. Gas includes your daily commute on each day you clocked in. Set rates in Settings →
        Pay and money.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  controls: { gap: space.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: 360 },
  stepText: { flex: 1, textAlign: 'center' },
  card: { gap: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  sumRow: { borderTopWidth: 1, paddingTop: space.sm },
  grow: { flex: 1 },
  tableHead: { flexDirection: 'row', gap: space.sm },
  tableRow: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderTopWidth: 1,
    borderRadius: radius.sm,
  },
  monthCol: { width: 56 },
  num: { flex: 1, textAlign: 'right' },
});
