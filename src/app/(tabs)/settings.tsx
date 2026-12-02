import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { AppText } from '@/components/AppText';
import { BackupSection } from '@/components/BackupSection';
import { CalendarSection } from '@/components/CalendarSection';
import { DrivingSection } from '@/components/DrivingSection';
import { EarlierRates } from '@/components/EarlierRates';
import { FinanceSection } from '@/components/FinanceSection';
import { PartnerSection } from '@/components/PartnerSection';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { GeoSection } from '@/components/GeoSection';
import { ListEditor } from '@/components/ListEditor';
import { NumberField } from '@/components/NumberField';
import { ReminderSection } from '@/components/ReminderSection';
import { Screen } from '@/components/Screen';
import { SummarySection } from '@/components/SummarySection';
import { Labeled, Section } from '@/components/Section';
import { SwitchRow } from '@/components/SwitchRow';
import { TextField } from '@/components/TextField';
import { TimeField } from '@/components/TimeField';
import { useToday } from '@/hooks/useToday';
import { DEFAULT_OVERTIME, useSettings, type ThemeChoice } from '@/store/settings';
import { formatBreak, usualBreakTime } from '@/timecard/breaks';
import { addDays, formatShortDate } from '@/timecard/dates';
import { revisionDetails } from '@/revision';
import { holidaysBetween } from '@/timecard/holidays';
import { space } from '@/theme';

const THEMES: [ThemeChoice, string][] = [
  ['system', 'Match phone'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];

/** Time off pay choices, as a multiple of the hourly rate. */
const PAY_RATES: [number, string][] = [
  [0, 'Not paid'],
  [1, 'Regular pay'],
  [1.5, '1.5× pay'],
];

const OVERTIME = ['None', '1.5× over 40 h a week', 'Custom'];

type GroupId = 'all' | 'work' | 'reminders' | 'money' | 'app';

/** The groups Settings can be narrowed to (owner request, 2 Dec 2026: easier to move through). */
const GROUPS: [GroupId, string][] = [
  ['all', 'All'],
  ['work', 'Work'],
  ['reminders', 'Reminders'],
  ['money', 'Money'],
  ['app', 'App'],
];

/** A group of sections: a heading when showing all, hidden when another group is picked. */
function Group({
  id,
  title,
  shown,
  children,
}: {
  id: GroupId;
  title: string;
  shown: GroupId;
  children: ReactNode;
}) {
  if (shown !== 'all' && shown !== id) return null;
  return (
    <View style={styles.group}>
      {shown === 'all' ? (
        <AppText variant="label" tone="muted" accessibilityRole="header" style={styles.groupTitle}>
          {title.toUpperCase()}
        </AppText>
      ) : null}
      {children}
    </View>
  );
}

export default function SettingsScreen() {
  const s = useSettings();
  const update = s.update;
  const today = useToday();
  const upcoming = [...holidaysBetween(s.holidays, today, addDays(today, 366))][0];

  const overtimeChoice =
    s.overtime.kind === 'none'
      ? 'None'
      : s.overtime.thresholdHours === 40 && s.overtime.multiplier === 1.5
        ? OVERTIME[1]
        : 'Custom';
  const weekly = s.overtime.kind === 'weekly' ? s.overtime : DEFAULT_OVERTIME;

  const scrollRef = useRef<ScrollViewInstance>(null);
  const [group, setGroup] = useState<GroupId>('all');
  const pick = (label: string) => {
    setGroup(GROUPS.find(([, l]) => l === label)?.[0] ?? 'all');
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <Screen scrollRef={scrollRef}>
      <AppText variant="display" accessibilityRole="header">
        Settings
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.groupsScroll}
        contentContainerStyle={styles.groups}>
        <ChoiceChips
          label="Show settings for"
          clearable={false}
          nowrap
          options={GROUPS.map(([, l]) => l)}
          value={GROUPS.find(([g]) => g === group)![1]}
          onChange={pick}
        />
      </ScrollView>
      <Group id="work" title="Your work" shown={group}>
        <Section title="About you">
          <AppText variant="caption" tone="muted">
            All optional. Shown at the top of the Week screen and kept on this device only.
          </AppText>
          <Labeled label="Name">
            <TextField
              label="Name"
              value={s.name}
              onChange={(name) => update({ name })}
              autoComplete="name"
            />
          </Labeled>
          <Labeled label="Badge number">
            <TextField
              label="Badge number"
              value={s.badge}
              onChange={(badge) => update({ badge })}
            />
          </Labeled>
          <Labeled label="Primary location">
            <TextField
              label="Primary location"
              value={s.primaryLocation}
              onChange={(primaryLocation) => update({ primaryLocation })}
            />
          </Labeled>
        </Section>

        <Section title="Work day">
          <Labeled
            label="Required hours per day"
            note="Used for min clock out and the weekly target (× 5).">
            <NumberField
              label="Required hours per day"
              unit="hours"
              max={24}
              value={s.requiredHours}
              onChange={(requiredHours) => requiredHours > 0 && update({ requiredHours })}
            />
          </Labeled>
          <Labeled
            label="Usual break (minutes)"
            note="Added to min clock out while you're clocked in, until you log the real break. Leave blank for none.">
            <NumberField
              label="Usual break"
              unit="minutes"
              max={240}
              value={s.usualBreakMinutes}
              onChange={(usualBreakMinutes) => update({ usualBreakMinutes })}
            />
          </Labeled>
          {s.usualBreakMinutes ? (
            <Labeled
              label="Usual break starts at"
              note={`Your usual break: ${formatBreak(usualBreakTime(s.usualBreakStart, s.usualBreakMinutes))}. New break times start here, and "Log + usual break" logs it at this time.`}>
              <TimeField
                label="Usual break starts at"
                value={s.usualBreakStart}
                onChange={(usualBreakStart) => update({ usualBreakStart })}
              />
            </Labeled>
          ) : null}
        </Section>

        <Section title="Company holidays">
          <SwitchRow
            label="Count holidays automatically"
            description="Each company holiday counts as a full day of Company Holiday time off unless you log something else that day."
            value={s.autoHolidays}
            onChange={(autoHolidays) => update({ autoHolidays })}
          />
          <AppText tone="muted">
            {s.holidays.length} {s.holidays.length === 1 ? 'holiday' : 'holidays'}, every year
            {upcoming ? ` · next: ${upcoming[1]}, ${formatShortDate(upcoming[0])}` : ''}
          </AppText>
          <Button label="Edit holidays" onPress={() => router.push('/holidays')} />
        </Section>

        <Section title="Lists">
          <Labeled label="Locations">
            <ListEditor
              itemName="location"
              items={s.locations}
              onChange={(locations) => update({ locations })}
            />
          </Labeled>
          <Labeled label="Time off types">
            <ListEditor
              itemName="time off type"
              items={s.timeOffTypes}
              onChange={(timeOffTypes) => update({ timeOffTypes })}
            />
          </Labeled>
        </Section>
      </Group>

      <Group id="reminders" title="Reminders" shown={group}>
        <ReminderSection />

        <CalendarSection />

        <SummarySection />

        <GeoSection />
      </Group>

      <Group id="money" title="Pay and money" shown={group}>
        <Section title="Pay">
          <AppText variant="caption" tone="muted">
            For an estimate of your pay before taxes. Not an official pay stub. Leave the rate blank
            to hide pay.
          </AppText>
          <Labeled label="Hourly rate now ($)">
            <NumberField
              label="Hourly rate"
              unit="dollars"
              max={10_000}
              value={s.hourlyRate ?? 0}
              onChange={(rate) => update({ hourlyRate: rate || null })}
            />
          </Labeled>
          {s.hourlyRate ? <EarlierRates /> : null}
          <Labeled label="Overtime">
            <ChoiceChips
              label="Overtime"
              options={OVERTIME}
              value={overtimeChoice}
              onChange={(choice) =>
                update({
                  overtime:
                    choice === 'None' || choice === ''
                      ? { kind: 'none' }
                      : choice === OVERTIME[1]
                        ? DEFAULT_OVERTIME
                        : { ...weekly, multiplier: 2 },
                })
              }
            />
          </Labeled>
          {overtimeChoice === 'Custom' ? (
            <View style={styles.pair}>
              <Labeled label="After (hours a week)">
                <NumberField
                  label="Overtime after"
                  unit="hours a week"
                  max={168}
                  value={weekly.thresholdHours}
                  onChange={(thresholdHours) => update({ overtime: { ...weekly, thresholdHours } })}
                />
              </Labeled>
              <Labeled label="Pay (× regular)">
                <NumberField
                  label="Overtime pay multiple"
                  unit="times regular pay"
                  max={5}
                  value={weekly.multiplier}
                  onChange={(multiplier) =>
                    multiplier > 0 && update({ overtime: { ...weekly, multiplier } })
                  }
                />
              </Labeled>
            </View>
          ) : null}
          <AppText variant="caption" tone="muted">
            Only hours worked (on site and remote) count toward overtime.
          </AppText>
          <SwitchRow
            label={`Salary: pay up to ${s.requiredHours} hours a day`}
            description={`Each day pays the hours you worked, up to your ${s.requiredHours} required hours. Paid time off counts toward them. Longer days show the extra as not paid.`}
            value={s.salaryDailyCap}
            onChange={(salaryDailyCap) => update({ salaryDailyCap })}
          />
          {s.timeOffTypes.map((t) => {
            const rate = s.timeOffPay[t] ?? 1;
            const label = PAY_RATES.find(([r]) => r === rate)?.[1] ?? `${rate}× pay`;
            return (
              <Labeled key={t} label={`${t} pay`}>
                <ChoiceChips
                  label={`${t} pay`}
                  options={PAY_RATES.map(([, l]) => l)}
                  value={label}
                  onChange={(l) =>
                    update({
                      timeOffPay: {
                        ...s.timeOffPay,
                        [t]: PAY_RATES.find(([, x]) => x === l)?.[0] ?? 1,
                      },
                    })
                  }
                />
              </Labeled>
            );
          })}
        </Section>

        <FinanceSection />

        <Section title="Savings and spending">
          <AppText variant="caption" tone="muted">
            Savings accounts and what each paycheck puts in them, and purchases outside your bills
            (typed in or from a card statement). Both come off what&apos;s left over on the Money
            tab.
          </AppText>
          <View style={styles.pair}>
            <Button label="Savings accounts" onPress={() => router.push('/savings')} />
            <Button label="Spending" onPress={() => router.push('/spending')} />
          </View>
        </Section>

        <PartnerSection />

        <DrivingSection />
      </Group>

      <Group id="app" title="App and data" shown={group}>
        <Section title="Look">
          <ChoiceChips
            label="Theme"
            options={THEMES.map(([, l]) => l)}
            value={THEMES.find(([k]) => k === s.theme)?.[1] ?? 'Match phone'}
            onChange={(l) => update({ theme: THEMES.find(([, x]) => x === l)?.[0] ?? 'system' })}
          />
        </Section>

        <BackupSection />
      </Group>

      {Platform.OS === 'web' ? (
        <AppText variant="caption" tone="muted">
          On the web, your time card is saved in this browser only. Clearing your browser&apos;s
          data deletes it, so back up regularly.
        </AppText>
      ) : (
        <AppText variant="caption" tone="muted">
          Your time card is saved on this phone only. Nothing is sent anywhere.
        </AppText>
      )}
      <AppText variant="caption" tone="muted">
        Punch&apos;d · {revisionDetails()}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  // Without flexGrow 0 the row stretches to fill a short group's spare height
  // (App), and the chips with it.
  groupsScroll: { flexGrow: 0 },
  groups: { flexGrow: 1, alignItems: 'flex-start' },
  group: { gap: space.md },
  groupTitle: { marginTop: space.sm, letterSpacing: 0.6 },
});
