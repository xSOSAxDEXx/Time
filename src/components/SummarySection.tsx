import { useState } from 'react';
import { Platform } from 'react-native';

import { useToday } from '@/hooks/useToday';
import { openAppSettings, requestPermission } from '@/notifications/scheduler';
import { emailWeekSummary, type Outcome } from '@/notifications/summaryMail';
import { useReminderState } from '@/notifications/useReminder';
import { useSettings } from '@/store/settings';
import { looksLikeEmail } from '@/timecard/weekSummary';

import { AppText } from './AppText';
import { Button } from './Button';
import { Labeled, Section } from './Section';
import { SwitchRow } from './SwitchRow';
import { TextField } from './TextField';

/** The weekly summary email (owner request, 1 Dec 2026). */
export function SummarySection() {
  const enabled = useSettings((s) => s.weeklySummaryEnabled);
  const email = useSettings((s) => s.weeklySummaryEmail);
  const update = useSettings((s) => s.update);
  const permission = useReminderState((s) => s.permission);
  const setPermission = useReminderState((s) => s.setPermission);
  const today = useToday();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const web = Platform.OS === 'web';
  const valid = looksLikeEmail(email);

  const turnOn = async (on: boolean) => {
    update({ weeklySummaryEnabled: on });
    if (on && !web && permission === 'undetermined') setPermission(await requestPermission());
  };

  return (
    <Section title="Weekly summary email">
      <AppText variant="caption" tone="muted">
        {web
          ? "Email yourself (or anyone) a summary of the week: where, when and how long you worked each day, miles, and each day's comment. Your email app opens with it filled in; you tap Send."
          : "Each Friday when you clock out (or at 6 PM if you haven't), Punch'd sends a notification. Tap it and your email app opens with the week's summary filled in: where, when and how long you worked each day, miles, and each day's comment. You tap Send; nothing is sent without you."}
      </AppText>
      {web ? null : (
        <SwitchRow
          label="Weekly summary on Fridays"
          description="A notification when your summary is ready to send."
          value={enabled}
          onChange={(on) => void turnOn(on)}
        />
      )}
      <Labeled label="Send it to">
        <TextField
          label="Email address for the weekly summary"
          value={email}
          onChange={(weeklySummaryEmail) => update({ weeklySummaryEmail })}
          placeholder="name@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
      </Labeled>
      {email && !valid ? (
        <AppText tone="warn">⚠ That doesn&apos;t look like an email address.</AppText>
      ) : null}
      {!email && enabled ? (
        <AppText tone="warn">⚠ Add the email address to send the summary to.</AppText>
      ) : null}
      {enabled && !web && permission === 'undetermined' ? (
        <Button
          label="Allow notifications"
          onPress={() => void requestPermission().then(setPermission)}
        />
      ) : null}
      {enabled && !web && permission === 'denied' ? (
        <>
          <AppText tone="warn">
            ⚠ Notifications are turned off for Punch&apos;d in your phone&apos;s settings, so the
            Friday notification can&apos;t come. The button below still works.
          </AppText>
          <Button label="Open phone settings" onPress={openAppSettings} />
        </>
      ) : null}
      <Button
        label="Email this week's summary"
        disabled={!valid}
        onPress={() => void emailWeekSummary(today).then(setOutcome)}
      />
      {outcome ? (
        <AppText accessibilityLiveRegion="polite" tone={outcome.ok ? 'good' : 'bad'}>
          {outcome.message}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="muted">
        {web
          ? "Browsers can't notify you once the page is closed, so on the web there's no Friday notification: use the button. "
          : ''}
        The address stays on this device (and in your backups).
      </AppText>
    </Section>
  );
}
