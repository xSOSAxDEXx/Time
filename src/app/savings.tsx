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
import { TextField } from '@/components/TextField';
import { usePayRule } from '@/hooks/usePayRule';
import { useTimeCard } from '@/hooks/useTimeCard';
import { useToday } from '@/hooks/useToday';
import { useSettings, type SavingsAccount } from '@/store/settings';
import { addDays, formatShortDate, fromKey, mondayOf } from '@/timecard/dates';
import { accountsNow } from '@/timecard/money';
import { formatMoney, showsPay } from '@/timecard/pay';
import { radius, space, useTheme } from '@/theme';

/** A stable empty list, for settings saved before savings existed. */
const NO_ACCOUNTS: SavingsAccount[] = [];

const UNITS: [SavingsAccount['unit'], string][] = [
  ['paycheck', '$ per paycheck'],
  ['percent', '% of take-home'],
];

const PRESETS = ['Emergency fund', 'Savings', 'Vacation', 'Holiday gifts', 'Other savings'];

const withYear = (key: string) => `${formatShortDate(key)}, ${fromKey(key).getFullYear()}`;

/**
 * Savings accounts (owner request, 2 Dec 2026): each one's balance and what
 * each paycheck puts in it. The Money tab takes what goes in off take-home
 * and estimates each balance today.
 */
export default function SavingsScreen() {
  const { colors } = useTheme();
  const today = useToday();
  const finance = useSettings((s) => s.finance);
  const accounts = finance.savings ?? NO_ACCOUNTS;
  const rule = usePayRule();
  const set = (savings: SavingsAccount[]) => {
    const f = useSettings.getState().finance;
    // A bill paid from an account that's gone is paid from pay again.
    const ids = new Set(savings.map((a) => a.id));
    const bills = f.bills.map((b) => {
      if (!b.from || ids.has(b.from)) return b;
      const { from: _gone, ...rest } = b;
      return rest;
    });
    useSettings.getState().update({ finance: { ...f, savings, bills } });
  };
  const change = (id: string, patch: Partial<SavingsAccount>) =>
    set(accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const close = () => (router.canGoBack() ? router.back() : router.replace('/money'));

  const earliest = accounts.reduce((min, a) => (a.asOf < min ? a.asOf : min), today);
  const { entries } = useTimeCard(mondayOf(earliest), addDays(mondayOf(today), 6));
  const now = useMemo(
    () => accountsNow(accounts, entries, today, rule, finance),
    [accounts, entries, today, rule, finance],
  );
  const total = now.reduce((s, a) => s + a.balance, 0);
  const card = [styles.card, { borderColor: colors.border, backgroundColor: colors.surface }];

  return (
    <Screen edges={['top', 'bottom']}>
      <AppText variant="title" accessibilityRole="header">
        Savings accounts
      </AppText>
      <AppText tone="muted">
        Enter each account&apos;s balance and what goes into it from each paycheck (a set amount, or
        a % of take-home, like a direct deposit split). The Money tab takes it off take-home before
        bills, and keeps an estimated balance going from the pay you log. Update the balance now and
        then to keep it true.
      </AppText>
      {!showsPay(rule) ? (
        <AppText tone="warn">
          Deposits from pay need an hourly rate (Settings → Pay). Balances still show.
        </AppText>
      ) : null}

      {accounts.length ? (
        <AppText variant="bodyStrong">Estimated total: {formatMoney(total)}</AppText>
      ) : null}

      {now.map(({ account: a, added, paid, balance }) => (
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
            <View style={styles.row}>
              <View style={styles.amount}>
                <NumberField
                  label={`${a.name}: from each paycheck`}
                  unit={a.unit === 'percent' ? 'percent' : 'dollars'}
                  max={a.unit === 'percent' ? 100 : 1_000_000}
                  value={a.amount}
                  onChange={(amount) => change(a.id, { amount })}
                />
              </View>
              <ChoiceChips
                label={`${a.name}: how it's given`}
                clearable={false}
                options={UNITS.map(([, l]) => l)}
                value={UNITS.find(([u]) => u === a.unit)![1]}
                onChange={(l) => {
                  const unit = UNITS.find(([, x]) => x === l)?.[0] ?? a.unit;
                  // A % and dollars don't convert, so switching starts at 0.
                  if (unit !== a.unit) change(a.id, { unit, amount: 0 });
                }}
              />
            </View>
          </Labeled>
          <AppText
            variant="caption"
            tone="muted"
            accessibilityLabel={`${a.name}: about ${formatMoney(balance)} now`}>
            {added > 0.004 || paid > 0.004
              ? `About ${formatMoney(balance)} now: ${formatMoney(a.balance)} on ${withYear(a.asOf)}${added > 0.004 ? ` + about ${formatMoney(added)} from pay` : ''}${paid > 0.004 ? ` − about ${formatMoney(paid)} of bills paid from it` : ''} since.`
              : `${formatMoney(balance)} on ${withYear(a.asOf)}.`}
          </AppText>
          <Button
            variant="quiet"
            label="Remove"
            accessibilityLabel={`Remove ${a.name}`}
            onPress={() => set(accounts.filter((x) => x.id !== a.id))}
          />
        </View>
      ))}

      {!accounts.length ? <AppText tone="muted">No savings accounts yet.</AppText> : null}
      <View style={styles.wrap}>
        {PRESETS.map((name) => (
          <Button
            key={name}
            label={`+ ${name}`}
            accessibilityLabel={`Add ${name}`}
            onPress={() =>
              set([
                ...accounts,
                { id: newId(), name, balance: 0, asOf: today, amount: 0, unit: 'paycheck' },
              ])
            }
          />
        ))}
      </View>
      <AppText variant="caption" tone="muted">
        Estimates: deposits are spread evenly over the days, not on your real paydays, and interest
        isn&apos;t counted. Kept on this device and in backups.
      </AppText>
      <Button variant="primary" label="Done" onPress={close} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  half: { flexGrow: 1, flexBasis: 150 },
  grow: { flex: 1, minWidth: 90 },
  amount: { width: 110 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
