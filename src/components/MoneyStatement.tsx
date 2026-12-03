import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Finance, Partner, PaySchedule, SavingsAccount } from '@/store/settings';
import { formatMiles, perPaycheck, type DrivingTotals, type Money } from '@/timecard/money';
import { formatMoney, formatRate } from '@/timecard/pay';
import { radius, space, useTheme } from '@/theme';

import { AppText } from './AppText';
import { partnerName } from './PartnerSection';

type Props = {
  money: Money;
  driving: DrivingTotals | null;
  finance: Finance;
  partner: Partner;
  /** The pay rates in the period, in order (more than one after a raise). */
  rates: number[];
  /** Mileage reimbursement for the period, shown apart: it isn't counted. */
  reimbursement: number | null;
  /** Gas is set up (MPG and price). */
  gasSet: boolean;
};

type Line = { label: string; amount: number; note?: string };

const PAYCHECK_WORD: Record<PaySchedule, string> = {
  weekly: 'weekly paycheck',
  biweekly: 'paycheck (every 2 weeks)',
  semimonthly: 'paycheck (twice a month)',
  monthly: 'monthly paycheck',
};

/** "62.5". */
const hours = (h: number) => String(Math.round(h * 100) / 100);

/**
 * Where the pay went, line by line (owner request, 2 Dec 2026: the boxes
 * were confusing and it wasn't clear what was counted). Every amount that
 * makes up "left over" is listed under its heading, and anything not set up
 * says so with where to set it, so nothing is counted out of sight.
 */
export function MoneyStatement({
  money: m,
  driving,
  finance,
  partner,
  rates,
  reimbursement,
  gasSet,
}: Props) {
  const { colors } = useTheme();
  const c = colors.chart;
  const who = partnerName(partner);
  const item = (key: string) => m.items[key] ?? 0;

  const taxes: Line[] = [
    { label: 'Federal income tax', amount: m.federal },
    { label: 'State income tax', amount: m.state },
    { label: 'Local or city tax', amount: m.local },
    { label: 'Social Security + Medicare', amount: m.fica },
  ].filter((l) => l.amount > 0.004);
  const deductions: Line[] = finance.deductions.map((d) => ({
    label: d.name,
    amount: item(`ded:${d.id}`),
    note: d.pretax ? 'before tax' : undefined,
  }));
  // Savings and investment deposits are money gone; the rest is still to be spent.
  const accountLine = (a: SavingsAccount): Line => ({
    label: a.name,
    amount: item(`save:${a.id}`),
    note:
      a.unit === 'rest'
        ? 'the rest of take-home'
        : a.unit === 'percent'
          ? `${a.amount}% of take-home`
          : `${formatMoney(a.amount)} a paycheck`,
  });
  const saved: Line[] = (finance.savings ?? []).filter((a) => a.saved).map(accountLine);
  const intoAccounts: Line[] = (finance.savings ?? [])
    .filter((a) => !a.saved)
    .map(accountLine)
    .filter((l) => l.amount > 0.004);
  const bills: Line[] = [
    ...finance.bills.map((b) => {
      const from = (finance.savings ?? []).find((a) => a.id === b.from);
      return {
        label: b.name,
        amount: item(`bill:${b.id}`),
        note: b.card
          ? cardBillNote(item(`bill:${b.id}`), item(`oncard:${b.id}`))
          : from
            ? `paid from ${from.name}`
            : undefined,
      };
    }),
    ...(partner.enabled
      ? partner.bills.map((b) => ({ label: `${b.name} (${who})`, amount: item(`pbill:${b.id}`) }))
      : []),
  ];
  // Each category: what was bought, plus what's expected for days no statement covers yet.
  const categories = new Set(
    Object.keys(m.items)
      .filter((k) => k.startsWith('spend:') || k.startsWith('expect:'))
      .map((k) => k.slice(k.indexOf(':') + 1))
      .filter((c) => c !== 'Gas'),
  );
  const spent: Line[] = [...categories]
    .map((label) => {
      const bought = item(`spend:${label}`);
      const expected = item(`expect:${label}`);
      return {
        label,
        amount: bought + expected,
        note: expected
          ? bought
            ? `${formatMoney(bought)} so far + ${formatMoney(expected)} expected`
            : `${formatMoney(expected)} expected`
          : undefined,
      };
    })
    .sort((a, b) => b.amount - a.amount);
  const cardGas = m.cardGas + m.expectedGas;
  const miles = driving ? driving.miles + driving.commuteMiles : 0;
  const workMiles = miles;
  const each = perPaycheck(m, finance.paySchedule);
  const perHour = m.paidHours > 0 ? m.takeHome / m.paidHours : null;

  // The bar: what each part is of everything coming in.
  const income = m.gross + m.partnerTakeHome;
  const parts = [
    { label: 'Taxes', value: m.taxes, color: c.timeOff },
    { label: 'Deductions', value: m.deductions, color: c.other },
    { label: 'Saved', value: m.saved, color: c.saved },
    { label: 'Bills and gas', value: m.bills + m.partnerBills + m.gas, color: c.onSite },
    { label: 'Spending', value: m.spending, color: c.spending },
    { label: 'Left over', value: Math.max(0, m.leftOver), color: c.remote },
  ]
    .filter((p) => p.value > 0.5)
    // `share`, not `value`, in styles (Reanimated's Babel plugin flags `.value`).
    .map((p) => ({ ...p, share: p.value }));
  const barTotal = parts.reduce((s, p) => s + p.value, 0);

  return (
    <View style={styles.wrap}>
      {barTotal > 0 && income > 0 ? (
        <View
          accessible
          accessibilityLabel={`Where it went: ${parts.map((p) => `${p.label} ${Math.round((p.value / barTotal) * 100)}%`).join(', ')}`}
          style={styles.barBlock}>
          <View style={[styles.bar, { backgroundColor: c.grid }]}>
            {parts.map((p) => (
              <View key={p.label} style={{ flex: p.share, backgroundColor: p.color }} />
            ))}
          </View>
          <View style={styles.legend}>
            {parts.map((p) => (
              <View key={p.label} style={styles.legendItem}>
                <View style={[styles.swatch, { backgroundColor: p.color }]} />
                <AppText variant="caption" tone="muted">
                  {p.label} {Math.round((p.value / barTotal) * 100)}%
                </AppText>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <Total
        label="Gross pay"
        amount={m.gross}
        note={[
          m.paidHours > 0.004 || m.summaryGross < 0.005
            ? `${hours(m.paidHours)} hours paid at ${
                rates.length > 1
                  ? `${rates.map(formatRate).join(', then ')} an hour`
                  : `${formatRate(rates[0] ?? 0)} an hour`
              }`
            : '',
          m.summaryGross > 0.004
            ? `${formatMoney(m.summaryGross)} from your pay summary, for days before your first logged day`
            : '',
          m.unpaidHours > 0.004 ? `${hours(m.unpaidHours)} hours past the salary cap not paid` : '',
        ]
          .filter(Boolean)
          .join('. ')}
      />

      <Group
        title="Taxes"
        sign="−"
        lines={taxes}
        empty="No taxes set up."
        fix="/settings"
        color={c.timeOff}
      />
      <Group
        title="Paycheck deductions"
        sign="−"
        lines={deductions}
        empty="None set up (401(k), health insurance…)."
        fix="/settings"
        color={c.other}
      />
      <Total
        label="Take-home pay"
        amount={m.takeHome}
        note={[
          each != null ? `About ${formatMoney(each)} a ${PAYCHECK_WORD[finance.paySchedule]}` : '',
          perHour != null ? `${formatMoney(perHour)} for each hour paid` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      />
      {partner.enabled ? (
        <Row label={`${who}'s take-home`} sign="+" amount={m.partnerTakeHome} strong />
      ) : null}

      <Group
        title="Into savings and investments"
        sign="−"
        lines={saved}
        empty="No savings or investment accounts."
        fix="/savings"
        fixLabel="Add one"
        color={c.saved}
      />
      <Group
        title="Bills"
        sign="−"
        lines={bills}
        empty="No bills set up."
        fix="/settings"
        color={c.onSite}
      />
      <Group
        title="Gas"
        sign="−"
        lines={
          cardGas > 0
            ? [
                ...(m.cardGas > 0
                  ? [
                      {
                        label: 'On your card',
                        amount: m.cardGas,
                        note: 'Gas purchases on your statements',
                      },
                    ]
                  : []),
                ...(m.expectedGas > 0
                  ? [
                      {
                        label: 'Expected',
                        amount: m.expectedGas,
                        note: 'Your usual gas, for days not on a statement yet',
                      },
                    ]
                  : []),
              ]
            : gasSet && miles
              ? [
                  {
                    label: 'Estimated from miles',
                    amount: m.gas,
                    note: `${formatMiles(miles)} at your MPG and gas price. Import a card statement to use what you really spent.`,
                  },
                ]
              : []
        }
        empty={
          gasSet
            ? 'No gas on your card and no miles driven.'
            : 'Not counted: import a card statement, or add MPG and gas price in Driving.'
        }
        fix={gasSet ? '/spending' : '/settings'}
        fixLabel={gasSet ? 'Import' : 'Set up'}
        color={c.onSite}
      />
      {workMiles > 0 ? (
        <View style={[styles.work, { borderColor: colors.border }]}>
          <AppText variant="label">Gas for work driving</AppText>
          {gasSet ? (
            <>
              {driving!.commuteMiles ? (
                <Row
                  label="Daily commute"
                  amount={m.commuteGas}
                  note={`${formatMiles(driving!.commuteMiles)} on ${driving!.commuteDays} ${driving!.commuteDays === 1 ? 'day' : 'days'} clocked in`}
                />
              ) : null}
              {driving!.miles ? (
                <Row
                  label="Work drives"
                  amount={m.tripGas}
                  note={`${formatMiles(driving!.miles)} in ${driving!.trips} logged ${driving!.trips === 1 ? 'drive' : 'drives'}${driving!.unknownTrips ? ` (${driving!.unknownTrips} without miles)` : ''}`}
                />
              ) : null}
              <Row label="Work driving" amount={m.commuteGas + m.tripGas} strong />
              {cardGas > 0 ? (
                <Row
                  label="Rest of your card gas"
                  amount={Math.max(0, cardGas - m.commuteGas - m.tripGas)}
                  note={
                    m.commuteGas + m.tripGas > cardGas
                      ? 'Work driving is more than the gas on your card: some was likely paid another way.'
                      : 'Personal driving'
                  }
                />
              ) : null}
            </>
          ) : (
            <AppText variant="caption" tone="muted">
              {formatMiles(workMiles)} of work driving. Add MPG and gas price in Settings → Driving
              to see what its gas cost.
            </AppText>
          )}
          <AppText variant="caption" tone="muted">
            Worked out from your miles, MPG and gas price; part of the gas above, not extra. Keep
            the miles for taxes: what you can deduct depends on your job, and driving to your
            regular workplace usually doesn&apos;t count. Ask a tax preparer.
          </AppText>
        </View>
      ) : null}
      <Group
        title="Other spending"
        sign="−"
        lines={spent}
        empty="No purchases logged."
        fix="/spending"
        fixLabel="Add or import"
        color={c.spending}
      />
      {m.expectedLess > 0.004 ? (
        <AppText variant="caption" tone="muted" style={styles.indent}>
          Expected amounts are {formatMoney(m.expectedLess)} lower: that&apos;s your card bills,
          counted under Bills.
        </AppText>
      ) : null}

      <View style={[styles.final, { borderColor: colors.text }]}>
        <Row
          label={partner.enabled ? `Left over with ${who}` : 'Left over'}
          sign="="
          amount={m.leftOver}
          strong
          tone={m.leftOver < 0 ? 'bad' : 'good'}
        />
        <AppText variant="caption" tone="muted">
          {m.leftOver < 0
            ? 'Spent more than came in. Short by ' + formatMoney(-m.leftOver) + '.'
            : 'What you have to spend or save after everything above.'}
        </AppText>
      </View>

      {(reimbursement != null && reimbursement > 0) || m.match > 0.004 || intoAccounts.length ? (
        <View style={[styles.aside, { backgroundColor: colors.surfaceSoft }]}>
          <AppText variant="label">Not counted above</AppText>
          {intoAccounts.length ? (
            <>
              {intoAccounts.map((l) => (
                <Row key={l.label} label={`Into ${l.label}`} amount={l.amount} note={l.note} />
              ))}
              <AppText variant="caption" tone="muted">
                Where your take-home goes. It&apos;s spent from there, so only the bills and
                spending above come off it.
              </AppText>
            </>
          ) : null}
          {m.match > 0.004 ? (
            <>
              <Row
                label="Company 401(k) match"
                amount={m.match}
                note="Goes into your 401(k), not your paycheck"
              />
              {m.retirement > 0.004 ? (
                <Row
                  label="Into your 401(k)"
                  amount={m.retirement + m.match}
                  note={`${formatMoney(m.retirement)} from your pay + the match`}
                />
              ) : null}
            </>
          ) : null}
          {reimbursement != null && reimbursement > 0 ? (
            <>
              <Row label="Mileage reimbursement" amount={reimbursement} />
              <AppText variant="caption" tone="muted">
                For drives logged as work, at your rate per mile. Not every employer pays it, so add
                it yourself if yours does.
              </AppText>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Row({
  label,
  amount,
  sign,
  strong,
  note,
  tone,
  indent,
}: {
  label: string;
  amount: number;
  sign?: string;
  strong?: boolean;
  note?: string;
  tone?: 'good' | 'bad';
  indent?: boolean;
}) {
  const said = sign === '−' ? 'minus ' : sign === '+' ? 'plus ' : '';
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${said}${formatMoney(amount)}${note ? `, ${note}` : ''}`}
      style={[styles.row, indent && styles.indent]}>
      <View style={styles.grow}>
        <AppText variant={strong ? 'bodyStrong' : 'body'}>{label}</AppText>
        {note ? (
          <AppText variant="caption" tone="muted">
            {note}
          </AppText>
        ) : null}
      </View>
      <AppText variant={strong ? 'number' : 'body'} tone={tone} style={styles.amount}>
        {sign && sign !== '=' ? `${sign} ` : ''}
        {formatMoney(amount)}
      </AppText>
    </View>
  );
}

function Total({ label, amount, note }: { label: string; amount: number; note?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.total, { borderColor: colors.border }]}>
      <Row label={label} amount={amount} strong note={note} />
    </View>
  );
}

/** Where a bill paid on the card is counted: the statements, or Bills until one covers it. */
function cardBillNote(counted: number, inSpending: number): string {
  if (counted < 0.005) return 'on your card: counted in your spending below';
  if (inSpending < 0.005) return 'on your card, until a statement has it';
  return `on your card: ${formatMoney(inSpending)} in your spending below, this until the next statement`;
}

function Group({
  title,
  sign,
  lines,
  empty,
  fix,
  fixLabel = 'Set up',
  color,
}: {
  title: string;
  sign: string;
  lines: Line[];
  empty: string;
  fix?: Href;
  fixLabel?: string;
  color: string;
}) {
  const sum = lines.reduce((s, l) => s + l.amount, 0);
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <View style={[styles.swatch, { backgroundColor: color }]} />
        <View style={styles.grow}>
          <Row label={title} sign={lines.length ? sign : undefined} amount={sum} strong />
        </View>
      </View>
      {lines.length ? (
        lines.map((l, i) => (
          <Row key={`${l.label}-${i}`} label={l.label} amount={l.amount} note={l.note} indent />
        ))
      ) : (
        <View style={[styles.row, styles.indent]}>
          <AppText variant="caption" tone="muted" style={styles.grow}>
            {empty}
          </AppText>
          {fix ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${fixLabel}: ${title}`}
              hitSlop={12}
              onPress={() => router.push(fix)}>
              <AppText variant="label" tone="accent">
                {fixLabel}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  barBlock: { gap: space.sm, marginBottom: space.sm },
  bar: { flexDirection: 'row', height: 14, borderRadius: radius.sm, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: space.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  indent: { paddingLeft: space.lg },
  grow: { flex: 1 },
  amount: { textAlign: 'right', minWidth: 96 },
  total: { borderTopWidth: 1, paddingTop: space.sm },
  group: { gap: 4 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  final: { borderTopWidth: 2, paddingTop: space.sm, gap: 2 },
  work: { gap: 4, borderLeftWidth: 3, paddingLeft: space.sm, marginLeft: space.lg },
  aside: { gap: space.xs, padding: space.sm, borderRadius: radius.md, marginTop: space.sm },
});
