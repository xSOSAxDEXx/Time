import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import type { Outcome } from '@/backup/backup';
import { calendarSupported } from '@/calendar/phone';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceChips } from '@/components/ChoiceChips';
import { DateField } from '@/components/DateField';
import { NumberField } from '@/components/NumberField';
import { Screen } from '@/components/Screen';
import { Labeled, Section } from '@/components/Section';
import { SwitchRow } from '@/components/SwitchRow';
import { TimeField } from '@/components/TimeField';
import { useSoftConfirm } from '@/hooks/useSoftConfirm';
import { useToday } from '@/hooks/useToday';
import { removePlan, savePlan } from '@/plans/actions';
import { useSettings } from '@/store/settings';
import { formatLongDate, isClockTime, isDateKey } from '@/timecard/dates';
import { newPlanId, timeOffDays, type Plan, type PlanKind } from '@/timecard/plans';
import { radius, space, type, useTheme } from '@/theme';

const KINDS: { kind: PlanKind; label: string }[] = [
  { kind: 'task', label: 'Work task' },
  { kind: 'timeOff', label: 'Time off' },
];

type Params = {
  id: string;
  kind?: string;
  title?: string;
  date?: string;
  endDate?: string;
  time?: string;
};

/** The plan to start from: the saved one, or a new one filled from the link (a calendar event). */
function startingPlan(p: Params, plans: Plan[], today: string, timeOffTypes: string[]): Plan {
  const saved = plans.find((x) => x.id === p.id);
  if (saved) return saved;
  const kind: PlanKind = p.kind === 'timeOff' ? 'timeOff' : 'task';
  const date = isDateKey(p.date) ? p.date : today;
  return kind === 'task'
    ? { id: '', kind, title: p.title ?? '', date, time: isClockTime(p.time) ? p.time : '' }
    : {
        id: '',
        kind,
        title: p.title ?? '',
        date,
        endDate: isDateKey(p.endDate) && p.endDate >= date ? p.endDate : date,
        timeOffType: timeOffTypes[0] ?? '',
      };
}

/** Add or change a work task reminder or planned time off (CLAUDE.md §3.15). */
export default function PlanScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<Params>();
  const today = useToday();
  const { plans, timeOffTypes, requiredHours, calendarId, holidays, autoHolidays } = useSettings();
  const [plan, setPlan] = useState(() => startingPlan(params, plans, today, timeOffTypes));
  const isNew = !plans.some((p) => p.id === plan.id);
  const [toCalendar, setToCalendar] = useState(isNew || !!plan.calendarEventId);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { armed, confirm } = useSoftConfirm();

  const close = () => (router.canGoBack() ? router.back() : router.replace('/plans'));
  const change = (patch: Partial<Plan>) => {
    setError('');
    setPlan((p) => ({ ...p, ...patch }) as Plan);
  };
  const setKind = (label: string) => {
    const kind = KINDS.find((k) => k.label === label)?.kind ?? 'task';
    if (kind === plan.kind) return;
    change(
      kind === 'task'
        ? { kind, time: '', endDate: undefined, timeOffType: undefined, hours: undefined }
        : { kind, endDate: plan.date, timeOffType: timeOffTypes[0] ?? '', time: undefined },
    );
  };

  const save = async () => {
    if (plan.kind === 'task' && !plan.title.trim()) return setError('Say what the task is.');
    if (plan.kind === 'timeOff' && !plan.timeOffType) return setError('Pick a time off type.');
    setBusy(true);
    const id = plan.id || newPlanId(plans);
    const done = await savePlan({ ...plan, id, title: plan.title.trim() }, toCalendar);
    setBusy(false);
    setPlan((p) => ({ ...p, id }));
    setOutcome(done);
  };

  const days = plan.kind === 'timeOff' ? timeOffDays(plan, autoHolidays ? holidays : []).length : 0;
  const canCalendar = calendarSupported();

  if (outcome) {
    return (
      <Screen edges={['top', 'bottom']}>
        <AppText variant="title" accessibilityRole="header">
          {plan.kind === 'task' ? 'Reminder saved' : 'Time off saved'}
        </AppText>
        <AppText accessibilityLiveRegion="polite" tone={outcome.ok ? 'good' : 'bad'}>
          {outcome.message}
        </AppText>
        <Button variant="primary" label="Done" onPress={close} />
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <AppText variant="title" accessibilityRole="header">
        {isNew
          ? 'New reminder or time off'
          : plan.kind === 'task'
            ? 'Change reminder'
            : 'Change time off'}
      </AppText>

      <Section title="What">
        <ChoiceChips
          label="Kind"
          clearable={false}
          options={KINDS.map((k) => k.label)}
          value={KINDS.find((k) => k.kind === plan.kind)!.label}
          onChange={setKind}
        />
        {plan.kind === 'timeOff' ? (
          <Labeled label="Time off type">
            <ChoiceChips
              label="Time off type"
              clearable={false}
              options={timeOffTypes}
              value={plan.timeOffType ?? ''}
              onChange={(timeOffType) => change({ timeOffType })}
            />
          </Labeled>
        ) : null}
        <Labeled
          label={plan.kind === 'task' ? 'Task' : 'Note (optional)'}
          note={plan.kind === 'task' ? 'e.g. Safety training, badge renewal' : undefined}>
          <TextInput
            value={plan.title}
            onChangeText={(title) => change({ title })}
            accessibilityLabel={plan.kind === 'task' ? 'Task' : 'Note'}
            placeholder={plan.kind === 'task' ? 'What is it?' : 'e.g. Family trip'}
            placeholderTextColor={colors.textMuted}
            style={[
              type.body,
              styles.input,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface },
            ]}
          />
        </Labeled>
      </Section>

      <Section title="When">
        <Labeled label={plan.kind === 'task' ? 'Day' : 'First day'}>
          <View style={styles.row}>
            <AppText variant="bodyStrong" style={styles.grow}>
              {formatLongDate(plan.date)}
            </AppText>
            <DateField
              label={plan.kind === 'task' ? 'Day' : 'First day'}
              buttonLabel="Change"
              value={plan.date}
              onChange={(date) =>
                change(
                  plan.kind === 'timeOff' && (plan.endDate ?? date) < date
                    ? { date, endDate: date }
                    : { date },
                )
              }
            />
          </View>
        </Labeled>
        {plan.kind === 'task' ? (
          <Labeled label="Time" note="With no time, the reminder comes at 8 AM.">
            <View style={styles.row}>
              <TimeField
                label="Time"
                value={plan.time ?? ''}
                onChange={(time) => change({ time })}
              />
              {plan.time ? (
                <Button variant="quiet" label="No set time" onPress={() => change({ time: '' })} />
              ) : null}
            </View>
          </Labeled>
        ) : (
          <>
            <Labeled label="Last day">
              <View style={styles.row}>
                <AppText variant="bodyStrong" style={styles.grow}>
                  {formatLongDate(plan.endDate ?? plan.date)}
                </AppText>
                <DateField
                  label="Last day"
                  buttonLabel="Change"
                  value={plan.endDate ?? plan.date}
                  onChange={(endDate) =>
                    change(endDate < plan.date ? { date: endDate, endDate } : { endDate })
                  }
                />
              </View>
            </Labeled>
            <Labeled
              label="Hours a day"
              note={`${days} work ${days === 1 ? 'day' : 'days'} (weekends and company holidays are left out). Days that already have something logged are left as they are. You're reminded the work day before at 3 PM.`}>
              <NumberField
                label="Hours of time off a day"
                unit="hours"
                max={24}
                value={plan.hours ?? requiredHours}
                onChange={(hours) => change({ hours: hours > 0 ? hours : undefined })}
              />
            </Labeled>
          </>
        )}
      </Section>

      {canCalendar ? (
        calendarId ? (
          <SwitchRow
            label="Add to my calendar"
            description="Adds it to the calendar chosen in Settings → Reminders and calendar (Google, Outlook or the phone's own)."
            value={toCalendar}
            onChange={setToCalendar}
          />
        ) : (
          <AppText variant="caption" tone="muted">
            To add these to your Google or Outlook calendar too, choose a calendar in Settings →
            Reminders and calendar.
          </AppText>
        )
      ) : null}

      {error ? (
        <AppText tone="bad" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}

      <View style={styles.row}>
        {!isNew ? (
          <Button
            grow
            label={armed === 'remove' ? 'Tap again to remove' : 'Remove'}
            accessibilityHint="Removes the reminder, its time off and its calendar event. Tap twice."
            onPress={() =>
              confirm('remove', () => {
                void removePlan(plan.id).then(close);
              })
            }
          />
        ) : (
          <Button grow label="Cancel" onPress={close} />
        )}
        <Button grow variant="primary" label="Save" disabled={busy} onPress={() => void save()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  grow: { flex: 1, minWidth: 160 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
  },
});
