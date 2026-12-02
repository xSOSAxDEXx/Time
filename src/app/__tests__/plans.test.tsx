import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import { useReminderState } from '@/notifications/useReminder';
import { useEntries } from '@/store/entries';
import { useSettings } from '@/store/settings';
import { useWeekView } from '@/store/weekView';

import WeekScreen from '../(tabs)/index';
import SettingsScreen from '../(tabs)/settings';
import TabsLayout from '../(tabs)/_layout';
import CalendarScreen from '../calendar';
import PlanScreen from '../plan/[id]';
import PlansScreen from '../plans';

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': WeekScreen,
  '(tabs)/settings': SettingsScreen,
  plans: PlansScreen,
  'plan/[id]': PlanScreen,
  calendar: CalendarScreen,
};
const notifications = jest.requireMock('expo-notifications') as {
  __scheduled: Map<string, { content: { title: string; body: string }; trigger: { date: Date } }>;
  __setPermission: (p: string) => void;
};
const calendar = jest.requireMock('expo-calendar/legacy') as {
  __state: {
    access: string;
    calendars: {
      id: string;
      title: string;
      allowsModifications: boolean;
      source: { name: string };
    }[];
    events: {
      id: string;
      calendarId: string;
      title: string;
      startDate: Date;
      endDate: Date;
      allDay: boolean;
    }[];
  };
};
const press = (name: string | RegExp) =>
  act(async () => fireEvent.press(screen.getByRole('button', { name })));

// Made-up reminders only (CLAUDE.md §7). 2030-01-09 is a Wednesday.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2030, 0, 9, 7, 0) });
  useSettings.getState().replaceAll({ holidays: [] });
  useEntries.setState({ entries: {} });
  useWeekView.getState().setMonday('2030-01-07');
  useReminderState.setState({ permission: null });
  notifications.__scheduled.clear();
  notifications.__setPermission('granted');
  Object.assign(calendar.__state, { access: 'undetermined', calendars: [], events: [] });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('reminders and time off', () => {
  it('adds a work task from the Week screen and reminds about it', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await press('Add a reminder or time off');
    expect(await screen.findByRole('header', { name: 'Reminders and time off' })).toBeOnTheScreen();
    expect(screen.getByText('Nothing coming up')).toBeOnTheScreen();
    await press('Add a work task');
    await act(async () => fireEvent.changeText(screen.getByLabelText('Task'), 'Safety training'));
    await press('Save');
    expect(await screen.findByText('Saved.')).toBeOnTheScreen();
    expect(useSettings.getState().plans).toMatchObject([
      { kind: 'task', title: 'Safety training', date: '2030-01-09', time: '' },
    ]);

    // Back on the Week screen: coming up, and the 8 AM reminder is scheduled.
    await press('Done');
    await press('Done');
    expect(await screen.findByText('Coming up')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^Reminder: Safety training, Wed, Jan 9/ }),
    ).toBeOnTheScreen();
    const [reminder] = [...notifications.__scheduled.entries()].filter(([id]) =>
      id.startsWith('clocked-plan-'),
    );
    expect(reminder[1].content).toMatchObject({ title: 'Safety training', body: 'Today.' });
    expect(reminder[1].trigger.date).toEqual(new Date(2030, 0, 9, 8));
  });

  it('asks what the task is before saving', async () => {
    await renderRouter(routes, { initialUrl: '/plan/new?kind=task' });
    await press('Save');
    expect(await screen.findByText('Say what the task is.')).toBeOnTheScreen();
    expect(useSettings.getState().plans).toEqual([]);
  });

  it('time off fills the days and can be removed', async () => {
    await renderRouter(routes, {
      initialUrl: '/plan/new?kind=timeOff&date=2030-01-10&endDate=2030-01-14',
    });
    expect(await screen.findByText(/^3 work days/)).toBeOnTheScreen();
    await press('Save');
    expect(await screen.findByText('Saved. Time off filled in on 3 days.')).toBeOnTheScreen();
    expect(Object.keys(useEntries.getState().entries).sort()).toEqual([
      '2030-01-10',
      '2030-01-11',
      '2030-01-14',
    ]);
    const id = useSettings.getState().plans[0].id;

    await renderRouter(routes, { initialUrl: `/plan/${id}` });
    await press('Remove');
    await press('Tap again to remove');
    expect(useSettings.getState().plans).toEqual([]);
    expect(useEntries.getState().entries).toEqual({});
  });
});

describe('the phone calendar (Android)', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    calendar.__state.calendars = [
      { id: 'cal-1', title: 'Team', allowsModifications: true, source: { name: 'Work account' } },
      { id: 'cal-2', title: 'Holidays', allowsModifications: false, source: { name: 'Google' } },
    ];
  });

  it('turns an upcoming event into time off', async () => {
    calendar.__state.access = 'granted';
    calendar.__state.events = [
      {
        id: 'ev-9',
        calendarId: 'cal-1',
        title: 'Vacation',
        allDay: true,
        // All-day events come as UTC midnights.
        startDate: new Date(Date.UTC(2030, 0, 21)),
        endDate: new Date(Date.UTC(2030, 0, 23)),
      },
    ];
    await renderRouter(routes, { initialUrl: '/calendar' });
    expect(await screen.findByText('Vacation')).toBeOnTheScreen();
    expect(screen.getByText('Mon, Jan 21 – Tue, Jan 22 · All day · Team')).toBeOnTheScreen();
    await press('Log Vacation as time off');
    await press('Save');
    expect(await screen.findByText('Saved. Time off filled in on 2 days.')).toBeOnTheScreen();
    expect(useSettings.getState().plans).toMatchObject([
      { kind: 'timeOff', title: 'Vacation', date: '2030-01-21', endDate: '2030-01-22' },
    ]);
  });

  it('Settings: allowing access lists the calendars that can be added to', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await press('Allow calendar access');
    expect(await screen.findByRole('radio', { name: 'Team' })).toBeOnTheScreen();
    expect(screen.queryByRole('radio', { name: 'Holidays' })).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('radio', { name: 'Team' })));
    expect(useSettings.getState().calendarId).toBe('cal-1');
  });
});
