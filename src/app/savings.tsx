import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { newId } from '@/components/BillsEditor';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { DateField } from '@/components/DateField';
import { NumberField } from '@/components/NumberField';
import { Screen } from '@/components/Screen';
import { Labeled } from '@/components/Section';
import { SwitchRow } from '@/components/SwitchRow';
import { TextField } from '@/components/TextField';
import { usePayRule } from '@/hooks/usePayRule';
import { useTimeCard } from '@/hooks/useTimeCard';
import { useToday } from '@/hooks/useToday';
import { useEntries } from '@/store/entries';
import { useSettings, type SavingsAccount } from '@/store/settings';
import { useSpending } from '@/store/spending';
import { addDays, formatShortDate, fromKey, mondayOf } from '@/timecard/dates';
import { accountsNow, firstLoggedDay } from '@/timecard/money';
import { formatMoney, showsPay } from '@/timecard/pay';
import { radius, space, useTheme } from '@/theme';

/** A stable empty list, for settings saved before accounts existed. */
const NO_ACCOUNTS: SavingsAccount[] = [];

const UNITS: [SavingsAccount['unit'], string][] = [
  ['paycheck', '$ per paycheck'],
  ['percent', '% of take-home'],
  ['rest', 'The rest'],
];

/** One-tap starting points: savings and investment ones count as saved. */
const PRESETS: [string, boolean][] = [
  ['Checking', false],
  ['Bills account', false],
  ['Savings', true],
  ['Emergency fund', true],
  ['Investments', true],
  ['Other account', false],
];

const NO_CARD = 'Not from an account';

const withYear = (key: string) => `${formatShortDate(key)}, ${fromKey(key).getFullYear()}`;

/**
 * Money accounts (owner request, 2 Dec 2026; were savings accounts): each
 * one's balance and what each paycheck puts in it, and which one the card
 * is paid from. The Money tab estimates each balance today; only savings
 * and investment accounts' deposits come off left over.
 */
export default function SavingsScreen() {
  const { colors } = useTheme();
  const today = useToday();
  const finance = useSettings((s) => s.finance);
  const accounts = finance.savings ?? NO_ACCOUNTS;
  const rule = usePayRule();
  const purchases = useSpending((s) => s.purchases);
  const allEntries = useEntries((s) => s.entries);
  const first = useMemo(() => firstLoggedDay(allEntries), [allEntries]);
  const set = (savings: SavingsAccount[]) => {
    const f = useSettings.getState().finance;
    // Bills and the card paid from an account that's gone are paid from pay again.
    const ids = new Set(savings.map((a) => a.id));
    const bills = f.bills.map((b) => {
      if (!b.from || ids.has(b.from)) return b;
      const { from: _gone, ...rest } = b;
      return rest;
    });
    const { cardFrom, ...others } = f;
    const card = cardFrom && ids.has(cardFrom) ? { cardFrom } : {};
    useSettings.getState().update({ finance: { ...others, ...card, savings, bills } });
  };
  const change = (id: string, patch: Partial<SavingsAccount>) =>
    set(accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const close = () => (router.canGoBack() ? router.back() : router.replace('/money'));

  const earliest = accounts.reduce((min, a) => (a.asOf < min ? a.asOf : min), today);
  const { entries } = useTimeCard(mondayOf(earliest), addDays(mondayOf(today), 6));
  const now = useMemo(
    () => accountsNow(accounts, entries, today, rule, finance, purchases, first),
    [accounts, entries, today, rule, finance, purchases, first],
  );
  const total = now.reduce((s, a) => s + a.balance, 0);
  const card = [styles.card, { borderColor: colors.border, backgroundColor: colors.surface }];

  return (
    <Screen edges={['top', 'bottom']}>
      <AppText variant="title" accessibilityRole="header">
        Money accounts
      </AppText>
      <AppText tone="muted">
        Checking, bills, savings or investment: enter each account&apos;s balance and what goes into
        it from each paycheck (a set amount, a % of take-home, or the rest, like a direct deposit
        split). Bills and card purchases paid from an account come off its balance. Update a balance
        now and then to keep it true.
      </AppText>
      {!showsPay(rule) ? (
        <AppText tone="warn">
          Deposits from pay need an hourly rate (Settings → Pay). Balances still show.
        </AppText>
      ) : null}

      {accounts.length ? (
        <AppText variant="bodyStrong">Estimated total: {formatMoney(total)}</AppText>
      ) : null}

      {now.map(({ account: a, added, billsPaid, cardPaid, balance }) => (
        <View key={a.id} style={card}>
          <Labeled label="Name">
            <TextField
              label="Account name"
              value={a.name}
              onChange={(name) => change(a.id, { name: name || a.name })}
            />
          </Labeled>
          <View style={styles.row}>
            <View style={styles.half}>
              <Labeled label="Balance ($)">
                <NumberField
                  label={`${a.name} balance`}
                  unit="dollars"
                  max={100_000_000}
                  value={a.balance}
                  // A new balance is as of today.
                  onChange={(b) => change(a.id, { balance: b, asOf: today })}
                />
              </Labeled>
            </View>
            <View style={styles.half}>
              <Labeled label="On">
                <View style={styles.row}>
                  <AppText style={styles.grow}>{withYear(a.asOf)}</AppText>
                  <DateField
                    label={`Day the ${a.name} balance was checked`}
                    buttonLabel="Change"
                    value={a.asOf}
                    onChange={(asOf) => asOf <= today && change(a.id, { asOf })}
                  />
                </View>
              </Labeled>
            </View>
          </View>
          <Labeled label="From each paycheck">
            <ChoiceChips
              label={`${a.name}: how it's given`}
              clearable={false}
              options={UNITS.map(([, l]) => l)}
              value={UNITS.find(([u]) => u === a.unit)?.[1] ?? UNITS[0][1]}
              onChange={(l) => {
                const unit = UNITS.find(([, x]) => x === l)?.[0] ?? a.unit;
                // A % and dollars don't convert, so switching starts at 0.
                if (unit !== a.unit) change(a.id, { unit, amount: 0 });
              }}
            />
            {a.unit !== 'rest' ? (
              <View style={styles.amount}>
                <NumberField
                  label={`${a.name}: from each paycheck`}
                  unit={a.unit === 'percent' ? 'percent' : 'dollars'}
                  max={a.unit === 'percent' ? 100 : 1_000_000}
                  value={a.amount}
                  onChange={(amount) => change(a.id, { amount })}
                />
              </View>
            ) : null}
          </Labeled>
          {a.unit === 'rest' ? (
            <AppText variant="caption" tone="muted">
              Gets whatever&apos;s left of each paycheck after the other accounts.
            </AppText>
          ) : null}
          <SwitchRow
            label="Savings or investment"
            description="What goes in is money put away, so the Money tab takes it off left over. Leave off for checking and bills accounts: that money is still to be spent."
            value={!!a.saved}
            onChange={(saved) => change(a.id, { saved })}
          />
          <AppText
            variant="caption"
            tone="muted"
            accessibilityLabel={`${a.name}: about ${formatMoney(balance)} now`}>
            {balanceNote(a, added, billsPaid, cardPaid, balance)}
          </AppText>
          <Button
            variant="quiet"
            label="Remove"
            accessibilityLabel={`Remove ${a.name}`}
            onPress={() => set(accounts.filter((x) => x.id !== a.id))}
          />
        </View>
      ))}

      {!accounts.length ? <AppText tone="muted">No money accounts yet.</AppText> : null}
      <View style={styles.wrap}>
        {PRESETS.map(([name, saved]) => (
          <Button
            key={name}
            label={`+ ${name}`}
            accessibilityLabel={`Add ${name}`}
            onPress={() =>
              set([
                ...accounts,
                {
                  id: newId(),
                  name,
                  balance: 0,
                  asOf: today,
                  amount: 0,
                  unit: 'paycheck',
                  ...(saved ? { saved } : {}),
                },
              ])
            }
          />
        ))}
      </View>
      {accounts.length ? (
        <Labeled label="Card purchases paid from">
          <ChoiceChips
            label="Card purchases paid from"
            clearable={false}
            options={[NO_CARD, ...accounts.map((a) => a.name)]}
            value={accounts.find((a) => a.id === finance.cardFrom)?.name ?? NO_CARD}
            onChange={(name) => {
              const f = useSettings.getState().finance;
              const account = accounts.find((a) => a.name === name);
              const { cardFrom: _old, ...others } = f;
              useSettings
                .getState()
                .update({ finance: account ? { ...f, cardFrom: account.id } : others });
            }}
          />
          <AppText variant="caption" tone="muted">
            The purchases on your imported statements and the ones you add (refunds taken off) come
            off this account&apos;s balance, as paying the card does. Bills can be paid from an
            account too: Settings → Finance and bills.
          </AppText>
        </Labeled>
      ) : null}
      <AppText variant="caption" tone="muted">
        Estimates: deposits and bills are spread evenly over the days, not on your real paydays and
        due dates, and interest isn&apos;t counted. Kept on this device and in backups.
      </AppText>
      <Button variant="primary" label="Done" onPress={close} />
    </Screen>
  );
}

/** "About $X now: $Y on Jan 6, 2030 + about $A from pay − about $B of bills − about $C on the card since." */
function balanceNote(
  a: SavingsAccount,
  added: number,
  billsPaid: number,
  cardPaid: number,
  balance: number,
): string {
  const on = `${formatMoney(a.balance)} on ${withYear(a.asOf)}`;
  const parts = [
    added > 0.004 ? ` + about ${formatMoney(added)} from pay` : '',
    billsPaid > 0.004 ? ` − about ${formatMoney(billsPaid)} of bills` : '',
    Math.abs(cardPaid) > 0.004
      ? cardPaid > 0
        ? ` − ${formatMoney(cardPaid)} on the card`
        : ` + ${formatMoney(-cardPaid)} of card refunds`
      : '',
  ].join('');
  return parts ? `About ${formatMoney(balance)} now: ${on}${parts} since.` : `${on}.`;
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  half: { flexGrow: 1, flexBasis: 150 },
  grow: { flex: 1, minWidth: 90 },
  amount: { width: 110 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
