import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { watchFridayClockOut } from '@/notifications/summaryWatch';
import { useReminderState } from '@/notifications/useReminder';
import { useEntries } from '@/store/entries';
import { useSettings } from '@/store/settings';
import { emptyEntry } from '@/timecard/types';

import SettingsScreen from '../(tabs)/settings';
import TabsLayout from '../(tabs)/_layout';

const routes = { '(tabs)/_layout': TabsLayout, '(tabs)/settings': SettingsScreen };
const notifications = jest.requireMock('expo-notifications') as {
  __scheduled: Map<
    string,
    { content: { title: string; data?: object }; trigger: { date?: Date } | null }
  >;
  __setPermission: (p: string, askAnswer?: string) => void;
};
const mail = jest.requireMock('expo-mail-composer') as {
  __composed: { recipients: string[]; subject: string; body: string }[];
};
const flush = () => act(async () => {});
const press = (name: string | RegExp) =>
  act(async () => fireEvent.press(screen.getByRole('button', { name })));

// Made-up people, places and dates only (CLAUDE.md §7). Jan 11 2030 is a Friday.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2030, 0, 9, 8, 0) });
  useEntries.setState({ entries: {} });
  useSettings.getState().replaceAll({ holidays: [] });
  useReminderState.setState({ permission: null, dismissedKey: null });
  notifications.__scheduled.clear();
  notifications.__setPermission('undetermined');
  mail.__composed.length = 0;
});
afterEach(() => jest.useRealTimers());

async function openSettings() {
  await renderRouter(routes, { initialUrl: '/settings' });
  await screen.findByRole('header', { name: 'Weekly summary email' });
  await flush();
}

describe('weekly summary email', () => {
  it('turns on, asks for notifications, and schedules 6 PM Friday', async () => {
    await openSettings();
    await act(async () =>
      fireEvent(screen.getByLabelText('Weekly summary on Fridays'), 'valueChange', true),
    );
    await flush();
    expect(screen.getByText('⚠ Add the email address to send the summary to.')).toBeOnTheScreen();
    expect(notifications.__scheduled.get('clocked-weekly-summary')).toBeUndefined();

    const field = screen.getByLabelText('Email address for the weekly summary');
    await act(async () => fireEvent.changeText(field, 'sam@example'));
    await act(async () => fireEvent(field, 'blur'));
    expect(screen.getByText(/doesn't look like an email address/)).toBeOnTheScreen();
    await act(async () => fireEvent.changeText(field, ' sam@example.com '));
    await act(async () => fireEvent(field, 'blur'));
    await flush();
    expect(useSettings.getState().weeklySummaryEmail).toBe('sam@example.com');
    const scheduled = notifications.__scheduled.get('clocked-weekly-summary');
    expect(scheduled?.trigger?.date).toEqual(new Date(2030, 0, 11, 18, 0));
    expect(scheduled?.content).toMatchObject({
      title: "Your week's summary is ready",
      data: { kind: 'weeklySummary', monday: '2030-01-07' },
    });

    await act(async () =>
      fireEvent(screen.getByLabelText('Weekly summary on Fridays'), 'valueChange', false),
    );
    await flush();
    expect(notifications.__scheduled.get('clocked-weekly-summary')).toBeUndefined();
  });

  it("opens the email app with this week's summary", async () => {
    useEntries.setState({
      entries: {
        '2030-01-07': {
          ...emptyEntry('2030-01-07'),
          start: '08:00',
          end: '16:30',
          breakHours: 0.5,
          clockInPlace: 'Main office',
          comment: 'Made-up note',
        },
      },
    });
    useSettings.getState().update({ weeklySummaryEmail: 'sam@example.com' });
    await openSettings();
    await press("Email this week's summary");
    expect(mail.__composed).toHaveLength(1);
    const [email] = mail.__composed;
    expect(email.recipients).toEqual(['sam@example.com']);
    expect(email.subject).toBe("Punch'd: week of Jan 7 – 13, 2030 — 8.00 hours");
    expect(email.body).toContain('  Where: Main office');
    expect(email.body).toContain('  Comment: Made-up note');
    expect(screen.getByText('Summary ready in your email app. Tap Send there.')).toBeOnTheScreen();
  });

  it('sends the notification when you clock out on Friday', async () => {
    jest.setSystemTime(new Date(2030, 0, 11, 15, 30));
    notifications.__setPermission('granted');
    useSettings
      .getState()
      .update({ weeklySummaryEnabled: true, weeklySummaryEmail: 'sam@example.com' });
    useEntries.setState({
      entries: { '2030-01-11': { ...emptyEntry('2030-01-11'), start: '07:00' } },
    });
    watchFridayClockOut();
    useEntries.getState().updateDay('2030-01-11', { end: '15:30' });
    await flush();
    expect(notifications.__scheduled.get('clocked-weekly-summary-2030-01-07')).toMatchObject({
      content: { data: { kind: 'weeklySummary', monday: '2030-01-07' } },
    });
    // The 6 PM one moves on to next Friday.
    expect(notifications.__scheduled.get('clocked-weekly-summary')?.trigger?.date).toEqual(
      new Date(2030, 0, 18, 18, 0),
    );
  });
});
