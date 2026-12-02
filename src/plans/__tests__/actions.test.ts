import { Platform } from 'react-native';

import { useReminderState } from '@/notifications/useReminder';
import { useEntries } from '@/store/entries';
import { useSettings } from '@/store/settings';
import type { Plan } from '@/timecard/plans';

import { removePlan, savePlan } from '../actions';

const calendar = jest.requireMock('expo-calendar/legacy') as {
  __state: { events: { id: string; title: string; allDay: boolean }[]; nextId: number };
};

// Made-up plans only (CLAUDE.md §7). 2030-01-14 is a Monday.
const trip: Plan = {
  id: 'plan-1',
  kind: 'timeOff',
  title: 'Family trip',
  date: '2030-01-14',
  endDate: '2030-01-16',
  timeOffType: 'PTO',
};

beforeEach(() => {
  useSettings.getState().replaceAll({ holidays: [] });
  useEntries.setState({ entries: {} });
  useReminderState.setState({ permission: 'granted' });
  calendar.__state.events = [];
});

describe('planned time off', () => {
  it('fills the empty work days, and removing it takes them back', async () => {
    useEntries.getState().updateDay('2030-01-15', { start: '08:00' });
    const done = await savePlan(trip, false);
    expect(done.message).toBe('Saved. Time off filled in on 2 days.');
    const { entries } = useEntries.getState();
    expect(entries['2030-01-14']).toMatchObject({ timeOffType: 'PTO', timeOffHours: 8 });
    expect(entries['2030-01-15']).toMatchObject({ start: '08:00', timeOffHours: 0 });
    expect(useSettings.getState().plans).toEqual([trip]);

    await removePlan('plan-1');
    expect(Object.keys(useEntries.getState().entries)).toEqual(['2030-01-15']);
    expect(useSettings.getState().plans).toEqual([]);
  });

  it('moving it moves the time off', async () => {
    await savePlan(trip, false);
    await savePlan({ ...trip, date: '2030-01-21', endDate: '2030-01-21' }, false);
    expect(Object.keys(useEntries.getState().entries)).toEqual(['2030-01-21']);
  });
});

describe('the phone calendar', () => {
  const os = Platform.OS;
  beforeEach(() => {
    Platform.OS = 'android';
    useSettings.getState().update({ calendarId: 'cal-1' });
  });
  afterEach(() => {
    Platform.OS = os;
  });

  it('adds it to the chosen calendar, updates it, and removes it with the plan', async () => {
    const done = await savePlan(trip, true);
    expect(done.message).toContain('Added to your calendar.');
    const saved = useSettings.getState().plans[0];
    expect(calendar.__state.events).toMatchObject([
      { id: saved.calendarEventId, title: 'PTO: Family trip', allDay: true },
    ]);
    await savePlan({ ...saved, title: 'Lake trip' }, true);
    expect(calendar.__state.events).toMatchObject([{ title: 'PTO: Lake trip' }]);
    await removePlan(saved.id);
    expect(calendar.__state.events).toEqual([]);
  });

  it('turning "Add to my calendar" off takes the event out', async () => {
    await savePlan(trip, true);
    await savePlan(useSettings.getState().plans[0], false);
    expect(calendar.__state.events).toEqual([]);
    expect(useSettings.getState().plans[0].calendarEventId).toBeUndefined();
  });
});
