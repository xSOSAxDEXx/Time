import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { GeoPlace } from '@/geofence/engine';
import { STANDARD_HOLIDAYS, type HolidayRule } from '@/timecard/holidays';
import type { EarlierRate } from '@/timecard/pay';
import type { Plan } from '@/timecard/plans';
import { SPENDING_CATEGORIES } from '@/timecard/spending';
import type { DateKey } from '@/timecard/types';

export type ThemeChoice = 'system' | 'light' | 'dark';

/** Minutes before the min clock-out time to remind (CLAUDE.md §3.8). */
export type ReminderLead = 0 | 5 | 10 | 15;

/**
 * Overtime for the pay estimate (CLAUDE.md §3.9): none, or hours worked over
 * a weekly threshold paid at a multiple of the regular rate.
 */
export type OvertimeRule =
  { kind: 'none' } | { kind: 'weekly'; thresholdHours: number; multiplier: number };

export type WeeklyOvertime = Extract<OvertimeRule, { kind: 'weekly' }>;

export const DEFAULT_OVERTIME: WeeklyOvertime = {
  kind: 'weekly',
  thresholdHours: 40,
  multiplier: 1.5,
};

/** How often paychecks come, for deductions entered per paycheck. */
export type PaySchedule = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly';

/** Each pay schedule and how it's shown in Settings. */
export const PAY_SCHEDULES: [PaySchedule, string][] = [
  ['weekly', 'Weekly'],
  ['biweekly', 'Every 2 weeks'],
  ['semimonthly', 'Twice a month'],
  ['monthly', 'Monthly'],
];

/**
 * Something taken out of each paycheck (CLAUDE.md §3.12). Before-tax
 * deductions lower income tax; before-tax health ones (health, dental,
 * vision, HSA) also lower Social Security and Medicare, retirement ones don't.
 */
export type Deduction = {
  id: string;
  name: string;
  kind: 'retirement' | 'health' | 'other';
  amount: number;
  unit: AmountUnit;
  pretax: boolean;
};

/** A household bill paid from take-home pay. */
export type Bill = {
  id: string;
  name: string;
  amount: number;
  per: 'week' | 'month' | 'year';
  /** The money account it's paid from (owner request, 2 Dec 2026), if any. */
  from?: string;
  /**
   * Paid on the card (owner request, 3 Dec 2026): the card statements
   * already have it, so it isn't counted twice. Never with `from`.
   */
  card?: boolean;
};

/**
 * A money account (owner request, 2 Dec 2026; was savings accounts):
 * checking, bills, savings or investment. Its balance on a day, and what
 * goes into it from each paycheck, as dollars, a % of take-home or the rest
 * (like a direct deposit split). Bills and card purchases can be paid from
 * it. Kept under `finance.savings`, the name it was saved with first.
 */
export type SavingsAccount = {
  id: string;
  name: string;
  /** The balance on `asOf`, as the person last checked it. */
  balance: number;
  asOf: DateKey;
  /** Put in from each paycheck: dollars, or % of take-home. 0 for none. */
  amount: number;
  /** `rest`: whatever's left of take-home after the other accounts. */
  unit: 'paycheck' | 'percent' | 'rest';
  /**
   * A savings or investment account: what goes in is taken off left over.
   * Off for checking and bills accounts, where it's still to be spent.
   */
  saved?: boolean;
};

/** How a tax or deduction is given: % of pay, $ per paycheck or $ per month. */
export type AmountUnit = 'percent' | 'paycheck' | 'month';

export type TaxKey = 'federal' | 'state' | 'local' | 'fica';

/**
 * The year-to-date totals from a work pay summary, typed in (owner request,
 * 2 Dec 2026). Punch'd works out the rates in Settings from them, and the
 * Money tab's Year view shows them as the real pay so far. Dollars, except
 * `hours`.
 */
export type PaySummary = {
  /** The day the summary runs to. */
  asOf: DateKey;
  gross: number;
  /** Regular hours and regular pay, for the hourly rate. 0 if not given. */
  hours: number;
  regularPay: number;
  /**
   * The pay rate now, from the latest pay statement (owner request: rates
   * change during the year). 0 if not given; then regular pay ÷ hours.
   */
  rate: number;
  federal: number;
  state: number;
  local: number;
  socialSecurity: number;
  medicare: number;
  /** Your 401(k) or other retirement, before tax. */
  retirement: number;
  /** Health, dental, vision, HSA… taken before tax. */
  otherPretax: number;
  /** Anything else taken out after tax. */
  afterTax: number;
  /** What the company put in your 401(k). Not part of your pay. */
  match: number;
  /** Pay rates before the latest, from imported pay statements. */
  earlierRates?: EarlierRate[];
};

/**
 * Finance and bills (CLAUDE.md §3.12). Each tax is a percentage of pay
 * unless `taxUnits` says it's dollars per paycheck or per month (the
 * `…Pct` fields then hold the dollars).
 */
export type Finance = {
  paySchedule: PaySchedule;
  federalPct: number;
  statePct: number;
  localPct: number;
  /** Social Security + Medicare (7.65% for most employees). */
  ficaPct: number;
  /** Missing (older saves) or missing a tax: a percentage. */
  taxUnits?: Partial<Record<TaxKey, AmountUnit>>;
  deductions: Deduction[];
  bills: Bill[];
  /** Money accounts and what each paycheck puts in them. */
  savings: SavingsAccount[];
  /** The money account card purchases are paid from, if any. */
  cardFrom?: string;
  /**
   * The company's 401(k) match (owner request, 2 Dec 2026): % of pay, or
   * dollars per paycheck or month. 0 = none. Goes into the 401(k), so it's
   * shown apart and never added to take-home.
   */
  match: number;
  matchUnit: AmountUnit;
  /** Totals from the work pay summary, or null. */
  paySummary: PaySummary | null;
};

export const DEFAULT_FINANCE: Finance = {
  paySchedule: 'biweekly',
  federalPct: 0,
  statePct: 0,
  localPct: 0,
  ficaPct: 7.65,
  deductions: [],
  bills: [],
  savings: [],
  match: 0,
  matchUnit: 'percent',
  paySummary: null,
};

/**
 * A spouse or partner's money (owner request, 3 Nov 2026): their take-home
 * pay and bills, added to yours on the Money tab while `enabled`. Kept when
 * turned off.
 */
export type Partner = {
  enabled: boolean;
  /** Blank shows as "Partner". */
  name: string;
  /** Their take-home pay per paycheck (after their taxes and deductions). */
  takeHome: number;
  paySchedule: PaySchedule;
  bills: Bill[];
};

export const DEFAULT_PARTNER: Partner = {
  enabled: false,
  name: '',
  takeHome: 0,
  paySchedule: 'biweekly',
  bills: [],
};

/** Miles between two places, either way round. */
export type Route = { from: string; to: string; miles: number };

/** Driving between places (CLAUDE.md §3.13). Null = not set. */
export type Driving = {
  mpg: number | null;
  /** Dollars per gallon. */
  gasPrice: number | null;
  /** Dollars per mile, e.g. an employer's or the IRS business rate. */
  reimbursePerMile: number | null;
  /**
   * Miles driven to work and back each day (owner request, 3 Nov 2026),
   * counted for gas on each day clocked in. Missing in older saves.
   */
  commuteMiles?: number | null;
  routes: Route[];
};

export const DEFAULT_DRIVING: Driving = {
  mpg: null,
  gasPrice: null,
  reimbursePerMile: null,
  routes: [],
};

/**
 * Preferences kept on this device (CLAUDE.md §3.6). Included in backup and
 * restore. Everything about the person starts blank: the app ships with no
 * personal data.
 */
export type Settings = {
  name: string;
  badge: string;
  primaryLocation: string;
  /** Required working hours per day. */
  requiredHours: number;
  locations: string[];
  timeOffTypes: string[];
  theme: ThemeChoice;
  reminderEnabled: boolean;
  reminderLeadMinutes: ReminderLead;
  /** Hourly rate for the pay estimate; null hides pay everywhere. */
  hourlyRate: number | null;
  /**
   * Rates paid before `hourlyRate` (owner request, 2 Dec 2026), each up to
   * and including its day, so past pay is estimated at what was paid then.
   */
  earlierRates: EarlierRate[];
  overtime: OvertimeRule;
  /** Salary (owner request, 2 Dec 2026): pay at most the required hours each day. */
  salaryDailyCap: boolean;
  /**
   * Pay for each time off type, as a multiple of the regular rate: 0 = not
   * paid, 1 = regular pay, 1.5 = time and a half. Types not listed are paid
   * at 1.
   */
  timeOffPay: Record<string, number>;
  /**
   * Usual break in minutes, added to min clock out while clocked in until
   * the real break is logged. 0 = off.
   */
  usualBreakMinutes: number;
  /** When the usual break starts, "HH:MM" (default noon). */
  usualBreakStart: string;
  /** Company holidays, kept from year to year. */
  holidays: HolidayRule[];
  /** Count each company holiday as a full day of Company Holiday time off, unless something else is logged. */
  autoHolidays: boolean;
  /** Ask to clock in/out, log breaks and drives on arriving and leaving places (Android). */
  geofencing: boolean;
  /** Circles on the map for places in the Locations list. */
  places: GeoPlace[];
  finance: Finance;
  driving: Driving;
  partner: Partner;
  /**
   * The weekly summary email (owner request, 1 Dec 2026): a notification
   * after clocking out on Friday (or at 6 PM Friday) opens an email to this
   * address, ready to send. Kept on this device only.
   */
  weeklySummaryEnabled: boolean;
  weeklySummaryEmail: string;
  /** Reminders for work tasks and planned time off (owner request, 2 Dec 2026). */
  plans: Plan[];
  /**
   * Spending categories (owner request, 2 Dec 2026). Editable; a card
   * statement's own categories that don't match one are added.
   */
  spendingCategories: string[];
  /**
   * The phone calendar reminders and time off are added to (Android), by
   * id; '' to not add them. Upcoming events are read from every calendar.
   */
  calendarId: string;
};

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  badge: '',
  primaryLocation: '',
  requiredHours: 8,
  locations: ['Main office', 'Remote', 'Client site', 'Vendor', 'Other'],
  timeOffTypes: ['PTO', 'Floating', 'Company Holiday', 'Unpaid'],
  theme: 'system',
  reminderEnabled: true,
  reminderLeadMinutes: 0,
  hourlyRate: null,
  earlierRates: [],
  overtime: DEFAULT_OVERTIME,
  salaryDailyCap: false,
  timeOffPay: { PTO: 1, Floating: 1, 'Company Holiday': 1, Unpaid: 0 },
  usualBreakMinutes: 0,
  usualBreakStart: '12:00',
  holidays: STANDARD_HOLIDAYS,
  autoHolidays: true,
  geofencing: false,
  places: [],
  finance: DEFAULT_FINANCE,
  driving: DEFAULT_DRIVING,
  partner: DEFAULT_PARTNER,
  weeklySummaryEnabled: false,
  weeklySummaryEmail: '',
  plans: [],
  calendarId: '',
  spendingCategories: SPENDING_CATEGORIES,
};

type SettingsState = Settings & {
  update: (patch: Partial<Settings>) => void;
  /** Replaces every setting, for restore (step 6). Missing ones fall back to defaults. */
  replaceAll: (settings: Partial<Settings>) => void;
};

export function pickSettings(state: Settings): Settings {
  const out = {} as Record<keyof Settings, unknown>;
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) out[key] = state[key];
  return out as Settings;
}

/**
 * Settings that are one object of fields with fixed names. A field added to
 * one of them in a later version is missing from what older versions saved,
 * so loading fills it in from the default. Add any new setting of this kind
 * here; a test checks none is left out. (Not `overtime`, `timeOffPay`: a
 * rule or a list of names, where filling in defaults would change them.)
 */
export const FIELD_GROUP_SETTINGS = ['finance', 'driving', 'partner'] as const;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Saved settings with defaults for anything added since they were saved, at both levels. */
export function withDefaults(saved: unknown): Settings {
  const s: Partial<Settings> = isPlainObject(saved) ? saved : {};
  const out = { ...DEFAULT_SETTINGS, ...s } as Record<keyof Settings, unknown>;
  for (const key of FIELD_GROUP_SETTINGS) {
    const value = s[key];
    out[key] = isPlainObject(value)
      ? { ...DEFAULT_SETTINGS[key], ...value }
      : DEFAULT_SETTINGS[key];
  }
  return out as Settings;
}

export const useSettings = create<SettingsState>()(
  persist<SettingsState, [], [], Settings>(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      replaceAll: (settings) => set({ ...DEFAULT_SETTINGS, ...settings }),
    }),
    {
      name: 'clocked-settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: pickSettings,
      // Settings (and fields within them) added in later versions get their defaults.
      merge: (persisted, current) => ({ ...current, ...withDefaults(persisted) }),
    },
  ),
);
