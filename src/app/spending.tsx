import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Outcome } from '@/backup/backup';
import { AppText } from '@/components/AppText';
import { newId } from '@/components/BillsEditor';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { DateField } from '@/components/DateField';
import { NumberField } from '@/components/NumberField';
import { Screen } from '@/components/Screen';
import { Labeled, Section } from '@/components/Section';
import { TextField } from '@/components/TextField';
import { useSoftConfirm } from '@/hooks/useSoftConfirm';
import { useToday } from '@/hooks/useToday';
import { importStatement } from '@/spending/actions';
import { useSpending } from '@/store/spending';
import { formatShortDate, toKey } from '@/timecard/dates';
import { formatMoney } from '@/timecard/pay';
import { ListEditor } from '@/components/ListEditor';
import { useSettings } from '@/store/settings';
import { spendingBetween } from '@/timecard/spending';
import { radius, space, useTheme } from '@/theme';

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

/** The first and last day of the month `offset` months from `today`'s. */
function monthRange(today: string, offset: number) {
  const [y, m] = today.split('-').map(Number);
  const first = new Date(y, m - 1 + offset, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  return {
    from: toKey(first),
    to: toKey(last),
    name: `${MONTHS[first.getMonth()]} ${first.getFullYear()}`,
  };
}

/**
 * Spending outside the bills (owner request, 2 Dec 2026): import a card or
 * bank statement saved as CSV, or add purchases by hand. The Money tab takes
 * them off what's left over.
 */
export default function SpendingScreen() {
  const { colors } = useTheme();
  const today = useToday();
  const purchases = useSpending((s) => s.purchases);
  const categories = useSettings((s) => s.spendingCategories);
  const { add, change, remove } = useSpending.getState();
  const [offset, setOffset] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    amount: 0,
    description: '',
    date: today,
    category: 'Other',
  });
  const [error, setError] = useState('');
  const { armed, confirm } = useSoftConfirm();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/money'));

  const month = monthRange(today, offset);
  const shown = purchases.filter((p) => p.date >= month.from && p.date <= month.to);
  const totals = spendingBetween(purchases, month.from, month.to);
  const biggest = Math.max(1, ...totals.byCategory.map(([, n]) => Math.abs(n)));
  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }];

  const addDraft = () => {
    if (!draft.amount) return setError('Enter how much it was.');
    add({
      id: newId(),
      date: draft.date,
      amount: draft.amount,
      description: draft.description || draft.category,
      category: draft.category,
      source: 'hand',
    });
    setError('');
    setOutcome({ ok: true, message: `Added ${formatMoney(draft.amount)}.` });
    setDraft({ ...draft, amount: 0, description: '' });
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <AppText variant="title" accessibilityRole="header">
        Spending
      </AppText>
      <AppText tone="muted">
        What you spend outside your bills: groceries, eating out, shopping. The Money tab takes it
        off what&apos;s left over.
      </AppText>

      <Section title="From a card statement">
        <AppText tone="muted">
          On your card or bank&apos;s website, download your transactions as a CSV file (it may say
          “Spreadsheet”, “Excel” or “CSV”), then choose it here.
          {Platform.OS === 'web' ? '' : ' Save it to Files or Drive first.'} Card payments are left
          out, refunds come off, and loading the same statement twice doesn&apos;t count anything
          twice. Nothing is linked to your card and nothing leaves this device.
        </AppText>
        <Button
          variant="primary"
          label="Import a statement (CSV)"
          onPress={() =>
            void importStatement().then((o) => {
              if (o) setOutcome(o);
            })
          }
        />
      </Section>

      {outcome ? (
        <AppText accessibilityLiveRegion="polite" tone={outcome.ok ? 'good' : 'bad'}>
          {outcome.message}
        </AppText>
      ) : null}

      <Section title="Add a purchase">
        <View style={styles.row}>
          <View style={styles.amount}>
            <Labeled label="Amount ($)">
              <NumberField
                label="Purchase amount"
                unit="dollars"
                max={1_000_000}
                value={draft.amount}
                onChange={(amount) => setDraft({ ...draft, amount })}
              />
            </Labeled>
          </View>
          <View style={styles.grow}>
            <Labeled label="What (optional)">
              <TextField
                label="What it was"
                placeholder="e.g. Groceries at the market"
                value={draft.description}
                onChange={(description) => setDraft({ ...draft, description })}
              />
            </Labeled>
          </View>
        </View>
        <Labeled label="Day">
          <View style={styles.row}>
            <AppText style={styles.grow}>
              {draft.date === today ? 'Today' : formatShortDate(draft.date)}
            </AppText>
            <DateField
              label="Day of the purchase"
              buttonLabel="Change"
              value={draft.date}
              onChange={(date) => setDraft({ ...draft, date })}
            />
          </View>
        </Labeled>
        <ChoiceChips
          label="Category"
          clearable={false}
          options={categories}
          value={draft.category}
          onChange={(category) => setDraft({ ...draft, category })}
        />
        {error ? <AppText tone="bad">{error}</AppText> : null}
        <Button label="Add purchase" onPress={addDraft} />
      </Section>

      <View style={card}>
        <View style={styles.monthRow}>
          <Button
            label="‹"
            accessibilityLabel="Previous month"
            onPress={() => setOffset(offset - 1)}
          />
          <AppText
            variant="bodyStrong"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={styles.monthText}>
            {month.name}
          </AppText>
          <Button
            label="›"
            accessibilityLabel="Next month"
            disabled={offset >= 0}
            onPress={() => setOffset(offset + 1)}
          />
        </View>
        <AppText variant="display" accessibilityLabel={`Spent ${formatMoney(totals.total)}`}>
          {formatMoney(totals.total)}
        </AppText>
        <AppText variant="caption" tone="muted">
          {totals.count
            ? `${totals.count} ${totals.count === 1 ? 'purchase' : 'purchases'}`
            : 'Nothing logged this month.'}
        </AppText>
        {totals.byCategory.map(([cat, n]) => (
          <View
            key={cat}
            accessible
            accessibilityLabel={`${cat}: ${formatMoney(n)}`}
            style={styles.catRow}>
            <AppText style={styles.catName}>{cat}</AppText>
            <View style={[styles.track, { backgroundColor: colors.chart.grid }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${(Math.abs(n) / biggest) * 100}%`,
                    backgroundColor: colors.chart.spending,
                  },
                ]}
              />
            </View>
            <AppText variant="number" style={styles.catAmount}>
              {formatMoney(n)}
            </AppText>
          </View>
        ))}
      </View>

      {shown.map((p) => (
        <View key={p.id} style={card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${p.description}, ${formatShortDate(p.date)}, ${p.category}, ${p.amount < 0 ? 'refund ' : ''}${formatMoney(Math.abs(p.amount))}`}
            accessibilityHint="Change its category or remove it"
            accessibilityState={{ expanded: open === p.id }}
            onPress={() => setOpen(open === p.id ? null : p.id)}
            style={styles.row}>
            <View style={styles.grow}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {p.description}
              </AppText>
              <AppText variant="caption" tone="muted">
                {formatShortDate(p.date)} · {p.category}
                {p.source === 'statement' ? ' · statement' : ''}
              </AppText>
            </View>
            <AppText variant="number" tone={p.amount < 0 ? 'good' : 'primary'}>
              {p.amount < 0 ? `− ${formatMoney(-p.amount)}` : formatMoney(p.amount)}
            </AppText>
          </Pressable>
          {open === p.id ? (
            <>
              <ChoiceChips
                label={`Category for ${p.description}`}
                clearable={false}
                options={categories}
                value={p.category}
                onChange={(category) => change(p.id, { category })}
              />
              <Button
                variant="quiet"
                label="Remove"
                accessibilityLabel={`Remove ${p.description}`}
                onPress={() => {
                  remove([p.id]);
                  setOpen(null);
                }}
              />
            </>
          ) : null}
        </View>
      ))}

      {shown.length ? (
        <Button
          variant="quiet"
          label={
            armed === 'month' ? 'Tap again to remove them all' : `Remove all from ${month.name}`
          }
          accessibilityHint="Removes every purchase in this month. Tap twice."
          onPress={() => confirm('month', () => remove(shown.map((p) => p.id)))}
        />
      ) : null}

      <Section title="Categories">
        <AppText variant="caption" tone="muted">
          Amazon, subscriptions (Netflix, Spotify, Apple, Prime…) and gas stations are spotted from
          the description. Other purchases take the statement&apos;s own category, and new ones from
          a statement are added here. Add your own, or remove ones you don&apos;t use. Gas shows
          under Gas on the Money tab, next to your work driving.
        </AppText>
        <ListEditor
          itemName="category"
          items={categories}
          onChange={(spendingCategories) => useSettings.getState().update({ spendingCategories })}
        />
      </Section>

      <Button variant="primary" label="Done" onPress={close} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  grow: { flex: 1, minWidth: 150 },
  amount: { width: 120 },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  monthText: { flex: 1, textAlign: 'center' },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  catName: { width: 110 },
  track: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5 },
  catAmount: { minWidth: 90, textAlign: 'right' },
});
