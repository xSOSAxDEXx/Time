/**
 * The backup file (CLAUDE.md §3.7): one JSON file with every setting and
 * every logged day. It's made on the device and goes only where the person
 * sends it.
 *
 * Restore also reads the time card HTML page's files (its data file
 * `timecard-data.json` and its Backup file), so the owner can bring their
 * history in on their own device. Nothing from those files is ever bundled
 * with the app.
 *
 * Nothing in a file is trusted: every field is checked, and parts that
 * can't be read are skipped (a day) or left blank (a field).
 */
import type { GeoPlace } from '@/geofence/engine';
import { MAX_CORNERS, type LatLng } from '@/geofence/outline';
import {
  DEFAULT_DRIVING,
  DEFAULT_FINANCE,
  DEFAULT_PARTNER,
  DEFAULT_SETTINGS,
  type Bill,
  type AmountUnit,
  type Deduction,
  type Driving,
  type Finance,
  type PaySummary,
  type Partner,
  type TaxKey,
  type OvertimeRule,
  type Route,
  type SavingsAccount,
  type Settings,
} from '@/store/settings';
import { MAX_BREAKS } from '@/timecard/breaks';
import { isClockTime, isDateKey, toKey } from '@/timecard/dates';
import type { HolidayRule } from '@/timecard/holidays';
import type { EarlierRate } from '@/timecard/pay';
import { MAX_PLANS, type Plan } from '@/timecard/plans';
import { MAX_PURCHASES, type Purchase } from '@/timecard/spending';
import {
  isEmptyEntry,
  type BreakTime,
  type Entries,
  type Entry,
  type Travel,
  type Trip,
} from '@/timecard/types';

export const BACKUP_FORMAT = 'clocked-backup';
export const BACKUP_VERSION = 1;
/** A file of just arrive-and-leave places, to share with coworkers (places.ts). */
export const PLACES_FORMAT = 'punchd-places';

export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  settings: Settings;
  /** Logged days, oldest first. Company holidays counted automatically aren't included. */
  entries: Entry[];
  /** Purchases outside the bills (added 2 Dec 2026; older backups have none). */
  spending?: Purchase[];
};

export function buildBackup(
  settings: Settings,
  entries: Entries,
  now = new Date(),
  purchases: Purchase[] = [],
): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    settings,
    entries: Object.values(entries)
      .filter((e) => !isEmptyEntry(e))
      .sort((a, b) => (a.date < b.date ? -1 : 1)),
    spending: purchases,
  };
}

/** e.g. "punchd-backup-2026-11-02.json" (the local date). */
export function backupFileName(now = new Date()): string {
  return `punchd-backup-${toKey(now)}.json`;
}

/** Where a file came from. */
export type BackupSource = 'clocked' | 'html-data' | 'html-backup';

export type ParsedBackup = {
  source: BackupSource;
  /** When a Punch'd backup was made (ISO), if the file says. */
  exportedAt?: string;
  entries: Entries;
  /**
   * The settings the file holds. A Punch'd backup replaces every setting
   * (missing ones go back to their defaults); the HTML page only had some,
   * and the rest are left as they are.
   */
  settings: Partial<Settings>;
  /** Days that couldn't be read at all. */
  skippedDays: number;
  /** Days kept with one or more fields left blank. */
  repairedDays: number;
  /** Settings that couldn't be read and were left out. */
  skippedSettings: number;
  /** Purchases, when the file has them (newer Punch'd backups). Unreadable ones are skipped. */
  purchases?: Purchase[];
};

export type ParseResult = ({ ok: true } & ParsedBackup) | { ok: false; message: string };

/** Bigger than any real time card file; refuses anything that isn't one. */
export const MAX_FILE_CHARS = 20_000_000;

const NOT_A_BACKUP =
  "This doesn't look like a Punch'd backup or a time card file. Choose a file that starts with “punchd-backup” (or “clocked-backup” from before the new name), or the time card page's data or backup file.";

const MAX_TEXT = 200;
const MAX_COMMENT = 5000;
const MAX_LIST = 100;
const MAX_HOLIDAYS = 100;
const MAX_TRIPS = 50;
const MAX_MILES = 5000;
const MAX_MONEY = 1_000_000;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v != null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';

/** A number, or a number written as text (the HTML page sometimes saved "1.5"). */
function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    if (!v.trim()) return 0;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  if (v == null) return 0;
  return null;
}

// ---------- days ----------

type Fields = {
  date: unknown;
  start: unknown;
  end: unknown;
  breakHours: unknown;
  remoteHours: unknown;
  timeOffHours: unknown;
  timeOffType: unknown;
  travel: unknown;
  location: unknown;
  comment: unknown;
  trips?: unknown;
  breaks?: unknown;
  clockInPlace?: unknown;
  clockOutPlace?: unknown;
  skipHoliday?: unknown;
};

/** Checks one day's fields. Null when the date can't be read. */
function readDay(f: Fields): { entry: Entry; repaired: boolean } | null {
  if (!isDateKey(f.date)) return null;
  let repaired = false;
  const time = (v: unknown): string => {
    if (v == null || v === '') return '';
    if (isString(v)) {
      // Accept "8:05" as well as "08:05".
      const padded = /^\d:\d{2}$/.test(v) ? `0${v}` : v;
      if (isClockTime(padded)) return padded;
    }
    repaired = true;
    return '';
  };
  const hours = (v: unknown): number => {
    const n = toNumber(v);
    if (n != null && n >= 0 && n <= 24) return n;
    repaired = true;
    return 0;
  };
  const str = (v: unknown, max = MAX_TEXT): string => {
    if (v == null) return '';
    if (isString(v)) return v.slice(0, max);
    repaired = true;
    return '';
  };
  const travel = ((): Travel => {
    const t = str(f.travel).trim().toLowerCase();
    if (t === 'yes') return 'Yes';
    if (t === 'no') return 'No';
    if (t) repaired = true;
    return '';
  })();
  const entry: Entry = {
    date: f.date,
    start: time(f.start),
    end: time(f.end),
    breakHours: hours(f.breakHours),
    remoteHours: hours(f.remoteHours),
    timeOffHours: hours(f.timeOffHours),
    timeOffType: str(f.timeOffType).trim(),
    travel,
    location: str(f.location).trim(),
    comment: str(f.comment, MAX_COMMENT),
  };
  if (Array.isArray(f.trips)) {
    const trips = f.trips.slice(0, MAX_TRIPS).map(readTrip);
    if (trips.some((t) => t == null)) repaired = true;
    const ok = trips.filter((t): t is Trip => t != null);
    if (ok.length) entry.trips = ok;
  } else if (f.trips != null) repaired = true;
  if (Array.isArray(f.breaks)) {
    const breaks = f.breaks
      .slice(0, MAX_BREAKS)
      .map((b): BreakTime | null =>
        isObject(b) && isClockTime(b.start) && isClockTime(b.end)
          ? { start: b.start, end: b.end }
          : null,
      );
    if (breaks.some((b) => b == null)) repaired = true;
    const ok = breaks.filter((b): b is BreakTime => b != null);
    if (ok.length) entry.breaks = ok;
  } else if (f.breaks != null) repaired = true;
  for (const key of ['clockInPlace', 'clockOutPlace'] as const) {
    const place = str(f[key]).trim();
    if (place) entry[key] = place;
  }
  if (f.skipHoliday === true) entry.skipHoliday = true;
  return { entry, repaired };
}

type DayResults = { entries: Entries; skippedDays: number; repairedDays: number };

function collectDays(raws: { key?: string; value: unknown }[], html: boolean): DayResults {
  const out: DayResults = { entries: {}, skippedDays: 0, repairedDays: 0 };
  for (const { key, value } of raws) {
    if (!isObject(value)) {
      out.skippedDays++;
      continue;
    }
    const fields: Fields = html
      ? {
          // The HTML page keyed days by date and used short field names.
          date: value.date ?? key,
          start: value.start,
          end: value.end,
          breakHours: value.brk,
          remoteHours: value.remote,
          timeOffHours: value.off,
          timeOffType: value.offType,
          travel: value.travel,
          location: value.loc,
          comment: value.comment,
        }
      : (value as Fields);
    const day = readDay(fields);
    if (!day) {
      out.skippedDays++;
      continue;
    }
    if (isEmptyEntry(day.entry)) continue;
    if (day.repaired) out.repairedDays++;
    out.entries[day.entry.date] = day.entry;
  }
  return out;
}

function readTrip(v: unknown): Trip | null {
  if (!isObject(v) || !isString(v.from) || !isString(v.to)) return null;
  const from = v.from.trim().slice(0, MAX_TEXT);
  const to = v.to.trim().slice(0, MAX_TEXT);
  if (!from || !to) return null;
  return inRange(v.miles, 0, MAX_MILES) ? { from, to, miles: v.miles } : { from, to };
}

// ---------- settings ----------

function readList(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const items = v
    .filter(isString)
    .map((s) => s.trim().slice(0, MAX_TEXT))
    .filter(Boolean);
  return [...new Set(items)].slice(0, MAX_LIST);
}

const inRange = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isInt = (v: unknown, min: number, max: number): v is number =>
  inRange(v, min, max) && Number.isInteger(v);

function readHoliday(v: unknown): HolidayRule | null {
  if (!isObject(v) || !isString(v.id) || !isString(v.name) || !v.name.trim()) return null;
  const base = { id: v.id.slice(0, MAX_TEXT), name: v.name.trim().slice(0, MAX_TEXT) };
  if (v.kind === 'fixed' && isInt(v.month, 1, 12) && isInt(v.day, 1, 31)) {
    return { ...base, kind: 'fixed', month: v.month, day: v.day, observed: v.observed === true };
  }
  if (
    v.kind === 'weekday' &&
    isInt(v.month, 1, 12) &&
    isInt(v.weekday, 0, 6) &&
    (v.nth === -1 || isInt(v.nth, 1, 4)) &&
    isInt(v.offsetDays, -14, 14)
  ) {
    return {
      ...base,
      kind: 'weekday',
      month: v.month,
      weekday: v.weekday,
      nth: v.nth as number,
      offsetDays: v.offsetDays,
    };
  }
  return null;
}

const id = (v: unknown, i: number) => (isString(v) && v ? v.slice(0, MAX_TEXT) : `item-${i}`);
const pct = (v: unknown, fallback: number) => (inRange(v, 0, 100) ? v : fallback);
const money = (v: unknown) => (inRange(v, 0, MAX_MONEY) ? v : null);

function readBills(v: unknown): Bill[] {
  return Array.isArray(v)
    ? v.slice(0, MAX_LIST).flatMap((b, i): Bill[] => {
        if (!isObject(b) || !isString(b.name)) return [];
        const per = b.per === 'week' || b.per === 'month' || b.per === 'year' ? b.per : null;
        const amount = money(b.amount);
        if (!per || amount == null) return [];
        const from =
          b.card === true
            ? { card: true }
            : isString(b.from) && b.from
              ? { from: b.from.slice(0, MAX_TEXT) }
              : {};
        return [{ id: id(b.id, i), name: b.name.slice(0, MAX_TEXT), amount, per, ...from }];
      })
    : [];
}

const SCHEDULES = ['weekly', 'biweekly', 'semimonthly', 'monthly'] as const;

function readSavings(v: unknown): SavingsAccount[] {
  return Array.isArray(v)
    ? v.slice(0, MAX_LIST).flatMap((a, i): SavingsAccount[] => {
        if (!isObject(a) || !isString(a.name) || !isDateKey(a.asOf)) return [];
        const unit =
          a.unit === 'percent' || a.unit === 'paycheck' || a.unit === 'rest' ? a.unit : null;
        const amount =
          unit === 'rest'
            ? 0
            : unit === 'percent'
              ? inRange(a.amount, 0, 100)
                ? a.amount
                : null
              : money(a.amount);
        const balance = inRange(a.balance, -MAX_MONEY * 10, MAX_MONEY * 10) ? a.balance : null;
        if (!unit || amount == null || balance == null) return [];
        return [
          {
            id: id(a.id, i),
            name: a.name.slice(0, MAX_TEXT),
            balance,
            asOf: a.asOf,
            amount,
            unit,
            ...(a.saved === true ? { saved: true } : {}),
          },
        ];
      })
    : [];
}

/** Purchases from a backup; unreadable ones are left out. */
export function readPurchases(v: unknown): Purchase[] {
  return Array.isArray(v)
    ? v.slice(0, MAX_PURCHASES).flatMap((p, i): Purchase[] => {
        if (!isObject(p) || !isDateKey(p.date) || !inRange(p.amount, -MAX_MONEY, MAX_MONEY))
          return [];
        return [
          {
            id: id(p.id, i),
            date: p.date,
            amount: p.amount,
            description: isString(p.description) ? p.description.slice(0, MAX_TEXT) : 'Purchase',
            category: isString(p.category) && p.category ? p.category.slice(0, 40) : 'Other',
            source: p.source === 'statement' ? 'statement' : 'hand',
          },
        ];
      })
    : [];
}

/** Earlier pay rates; bad ones are left out, one per day, in date order. */
function readEarlierRates(v: unknown): EarlierRate[] {
  if (!Array.isArray(v)) return [];
  const byDay = new Map<string, EarlierRate>();
  for (const r of v.slice(0, MAX_LIST)) {
    if (isObject(r) && isDateKey(r.until) && inRange(r.rate, 0, 100_000) && r.rate > 0)
      byDay.set(r.until, { until: r.until, rate: r.rate });
  }
  return [...byDay.values()].sort((a, b) => (a.until < b.until ? -1 : 1));
}

const PAY_SUMMARY_FIELDS = [
  'gross',
  'hours',
  'regularPay',
  'rate',
  'federal',
  'state',
  'local',
  'socialSecurity',
  'medicare',
  'retirement',
  'otherPretax',
  'afterTax',
  'match',
] as const;

/** A pay summary needs its day and gross pay; other bad numbers count as 0. */
function readPaySummary(v: unknown): PaySummary | null {
  if (!isObject(v) || !isDateKey(v.asOf)) return null;
  const gross = money(v.gross);
  if (!gross) return null;
  const out = { asOf: v.asOf } as PaySummary;
  for (const k of PAY_SUMMARY_FIELDS) out[k] = money(v[k]) ?? 0;
  const rates = readEarlierRates(v.earlierRates);
  if (rates.length) out.earlierRates = rates;
  return out;
}

function readFinance(v: unknown): Finance | null {
  if (!isObject(v)) return null;
  const deductions: Deduction[] = Array.isArray(v.deductions)
    ? v.deductions.slice(0, MAX_LIST).flatMap((d, i): Deduction[] => {
        if (!isObject(d) || !isString(d.name)) return [];
        const unit =
          d.unit === 'percent' || d.unit === 'paycheck' || d.unit === 'month' ? d.unit : null;
        const kind = d.kind === 'retirement' || d.kind === 'health' ? d.kind : 'other';
        const amount =
          unit === 'percent' ? (inRange(d.amount, 0, 100) ? d.amount : null) : money(d.amount);
        if (!unit || amount == null) return [];
        return [
          {
            id: id(d.id, i),
            name: d.name.slice(0, MAX_TEXT),
            kind,
            amount,
            unit,
            pretax: d.pretax === true,
          },
        ];
      })
    : [];
  const bills = readBills(v.bills);
  const rawUnits = isObject(v.taxUnits) ? v.taxUnits : {};
  const taxUnits: Partial<Record<TaxKey, AmountUnit>> = {};
  for (const key of ['federal', 'state', 'local', 'fica'] as const) {
    const u = rawUnits[key];
    if (u === 'paycheck' || u === 'month') taxUnits[key] = u;
  }
  // A percentage (0–100), or dollars when the tax's unit says so.
  const tax = (key: TaxKey, x: unknown, fallback: number) =>
    taxUnits[key] ? (money(x) ?? 0) : pct(x, fallback);
  return {
    paySchedule: SCHEDULES.find((x) => x === v.paySchedule) ?? DEFAULT_FINANCE.paySchedule,
    federalPct: tax('federal', v.federalPct, 0),
    statePct: tax('state', v.statePct, 0),
    localPct: tax('local', v.localPct, 0),
    ficaPct: tax('fica', v.ficaPct, DEFAULT_FINANCE.ficaPct),
    ...(Object.keys(taxUnits).length ? { taxUnits } : {}),
    deductions,
    bills,
    savings: readSavings(v.savings),
    ...(isString(v.cardFrom) && v.cardFrom ? { cardFrom: v.cardFrom.slice(0, MAX_TEXT) } : {}),
    ...readMatch(v.match, v.matchUnit),
    paySummary: readPaySummary(v.paySummary),
  };
}

function readMatch(amount: unknown, unit: unknown): Pick<Finance, 'match' | 'matchUnit'> {
  const matchUnit = unit === 'paycheck' || unit === 'month' ? unit : 'percent';
  const match = matchUnit === 'percent' ? pct(amount, 0) : (money(amount) ?? 0);
  return { match, matchUnit };
}

function readDriving(v: unknown): Driving | null {
  if (!isObject(v)) return null;
  const orNull = (x: unknown, max: number) => (inRange(x, 0, max) ? x : null);
  const routes: Route[] = Array.isArray(v.routes)
    ? v.routes.slice(0, MAX_LIST * 4).flatMap((r): Route[] => {
        const trip = readTrip(r);
        return trip && trip.miles != null
          ? [{ from: trip.from, to: trip.to, miles: trip.miles }]
          : [];
      })
    : [];
  return {
    mpg: orNull(v.mpg, 200) || DEFAULT_DRIVING.mpg,
    gasPrice: orNull(v.gasPrice, 100),
    reimbursePerMile: orNull(v.reimbursePerMile, 10),
    ...(inRange(v.commuteMiles, 0, MAX_MILES) && v.commuteMiles > 0
      ? { commuteMiles: v.commuteMiles }
      : {}),
    routes,
  };
}

function readPartner(v: unknown): Partner | null {
  if (!isObject(v)) return null;
  return {
    enabled: v.enabled === true,
    name: isString(v.name) ? v.name.trim().slice(0, MAX_TEXT) : '',
    takeHome: money(v.takeHome) ?? 0,
    paySchedule: SCHEDULES.find((x) => x === v.paySchedule) ?? DEFAULT_PARTNER.paySchedule,
    bills: readBills(v.bills),
  };
}

function readOvertime(v: unknown): OvertimeRule | null {
  if (!isObject(v)) return null;
  if (v.kind === 'none') return { kind: 'none' };
  if (v.kind === 'weekly' && inRange(v.thresholdHours, 0, 168) && inRange(v.multiplier, 1, 10)) {
    return { kind: 'weekly', thresholdHours: v.thresholdHours, multiplier: v.multiplier };
  }
  return null;
}

/** Places with a circle (and maybe an outline); unreadable ones are left out. */
export function readPlaces(v: unknown): GeoPlace[] | null {
  return Array.isArray(v)
    ? v
        .slice(0, MAX_LIST)
        .filter(
          (p): p is GeoPlace =>
            isObject(p) &&
            isString(p.location) &&
            !!p.location.trim() &&
            inRange(p.latitude, -90, 90) &&
            inRange(p.longitude, -180, 180) &&
            inRange(p.radiusMeters, 50, 5000),
        )
        .map((p) => {
          const outline = Array.isArray(p.outline)
            ? p.outline
                .slice(0, MAX_CORNERS)
                .filter(
                  (c): c is LatLng =>
                    isObject(c) && inRange(c.latitude, -90, 90) && inRange(c.longitude, -180, 180),
                )
                .map((c) => ({ latitude: c.latitude, longitude: c.longitude }))
            : [];
          return {
            location: p.location.slice(0, MAX_TEXT),
            latitude: p.latitude,
            longitude: p.longitude,
            radiusMeters: p.radiusMeters,
            ...(outline.length ? { outline } : {}),
          };
        })
    : null;
}

/** A reminder or planned time off; anything that can't be read is left out. */
function readPlan(v: unknown): Plan | null {
  if (!isObject(v) || !isString(v.id) || !v.id || !isDateKey(v.date)) return null;
  const base = {
    id: v.id.slice(0, MAX_TEXT),
    title: isString(v.title) ? v.title.slice(0, MAX_TEXT) : '',
    date: v.date,
    ...(isString(v.calendarEventId) && v.calendarEventId
      ? { calendarEventId: v.calendarEventId.slice(0, MAX_TEXT) }
      : {}),
  };
  if (v.kind === 'task') {
    return { ...base, kind: 'task', time: isClockTime(v.time) ? v.time : '' };
  }
  if (v.kind === 'timeOff') {
    return {
      ...base,
      kind: 'timeOff',
      endDate: isDateKey(v.endDate) && v.endDate >= v.date ? v.endDate : v.date,
      timeOffType: isString(v.timeOffType) ? v.timeOffType.slice(0, MAX_TEXT) : '',
      ...(inRange(v.hours, 0.25, 24) ? { hours: v.hours } : {}),
    };
  }
  return null;
}

/** Each setting's check: the value to keep, or null when it can't be read. */
const SETTING_READERS: { [K in keyof Settings]: (v: unknown) => Settings[K] | null } = {
  name: (v) => (isString(v) ? v.slice(0, MAX_TEXT) : null),
  badge: (v) => (isString(v) ? v.slice(0, MAX_TEXT) : null),
  primaryLocation: (v) => (isString(v) ? v.slice(0, MAX_TEXT) : null),
  requiredHours: (v) => (inRange(v, 0.25, 24) ? v : null),
  locations: readList,
  timeOffTypes: readList,
  theme: (v) => (v === 'system' || v === 'light' || v === 'dark' ? v : null),
  reminderEnabled: (v) => (typeof v === 'boolean' ? v : null),
  reminderLeadMinutes: (v) => (v === 0 || v === 5 || v === 10 || v === 15 ? v : null),
  hourlyRate: (v) => (v === null ? null : inRange(v, 0, 100_000) ? v : null),
  earlierRates: (v) => (Array.isArray(v) ? readEarlierRates(v) : null),
  overtime: readOvertime,
  salaryDailyCap: (v) => (typeof v === 'boolean' ? v : null),
  timeOffPay: (v) => {
    if (!isObject(v)) return null;
    const out: Record<string, number> = {};
    for (const [type, rate] of Object.entries(v).slice(0, MAX_LIST)) {
      if (inRange(rate, 0, 10)) out[type.slice(0, MAX_TEXT)] = rate;
    }
    return out;
  },
  usualBreakMinutes: (v) => (isInt(v, 0, 480) ? v : null),
  usualBreakStart: (v) => (isClockTime(v) ? v : null),
  holidays: (v) =>
    Array.isArray(v)
      ? v
          .slice(0, MAX_HOLIDAYS)
          .map(readHoliday)
          .filter((h): h is HolidayRule => h != null)
      : null,
  autoHolidays: (v) => (typeof v === 'boolean' ? v : null),
  geofencing: (v) => (typeof v === 'boolean' ? v : null),
  places: readPlaces,
  finance: readFinance,
  driving: readDriving,
  partner: readPartner,
  weeklySummaryEnabled: (v) => (typeof v === 'boolean' ? v : null),
  weeklySummaryEmail: (v) => (isString(v) ? v.trim().slice(0, MAX_TEXT) : null),
  plans: (v) =>
    Array.isArray(v)
      ? v
          .slice(0, MAX_PLANS)
          .map(readPlan)
          .filter((p): p is Plan => p != null)
      : null,
  calendarId: (v) => (isString(v) ? v.slice(0, MAX_TEXT) : null),
  spendingCategories: readList,
};

function readClockedSettings(raw: unknown): { settings: Partial<Settings>; skipped: number } {
  const settings: Partial<Settings> = {};
  let skipped = 0;
  if (!isObject(raw)) return { settings, skipped: 1 };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (!(key in raw)) continue;
    const value = SETTING_READERS[key](raw[key]);
    // hourlyRate's "no rate" is null too, so check the raw value for it.
    if (value == null && !(key === 'hourlyRate' && raw[key] === null)) skipped++;
    else (settings as Record<string, unknown>)[key] = value;
  }
  return { settings, skipped };
}

/** The HTML page's settings, under the app's names. */
function readHtmlSettings(raw: unknown): { settings: Partial<Settings>; skipped: number } {
  if (!isObject(raw)) return { settings: {}, skipped: 0 };
  // The page saved "" for match system; a file without a theme leaves yours alone.
  const theme = raw.theme === '' || raw.theme === null ? 'system' : raw.theme;
  return readClockedSettings({
    ...(raw.name !== undefined && { name: raw.name }),
    ...(raw.badge !== undefined && { badge: raw.badge }),
    ...(raw.primaryLoc !== undefined && { primaryLocation: raw.primaryLoc }),
    ...(raw.reqHours !== undefined && { requiredHours: toNumber(raw.reqHours) }),
    ...(raw.locations !== undefined && { locations: raw.locations }),
    ...(raw.offTypes !== undefined && { timeOffTypes: raw.offTypes }),
    ...(theme !== undefined && { theme }),
  });
}

// ---------- the whole file ----------

/** Reads a backup file's text: a Punch'd backup, or the time card page's data or backup file. */
export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_FILE_CHARS) return { ok: false, message: NOT_A_BACKUP };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, message: NOT_A_BACKUP };
  }
  if (!isObject(data)) return { ok: false, message: NOT_A_BACKUP };

  if (data.format === PLACES_FORMAT) {
    return {
      ok: false,
      message:
        'This is a places file, not a backup. Add its places from Settings → Arrive and leave → Import places.',
    };
  }

  if (data.format === BACKUP_FORMAT) {
    if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
      return {
        ok: false,
        message:
          "This backup was made by a newer version of Punch'd. Update the app, then try again.",
      };
    }
    if (!Array.isArray(data.entries)) return { ok: false, message: NOT_A_BACKUP };
    const days = collectDays(
      data.entries.map((value) => ({ value })),
      false,
    );
    const { settings, skipped } = readClockedSettings(data.settings);
    return {
      ok: true,
      source: 'clocked',
      exportedAt: isString(data.exportedAt) ? data.exportedAt : undefined,
      ...days,
      settings,
      skippedSettings: skipped,
      ...(Array.isArray(data.spending) ? { purchases: readPurchases(data.spending) } : {}),
    };
  }

  // The time card HTML page: { settings, entries: { "YYYY-MM-DD": {...} } }.
  // Its data file also says app: "time-card".
  if (isObject(data.entries)) {
    const days = collectDays(
      Object.entries(data.entries).map(([key, value]) => ({ key, value })),
      true,
    );
    const { settings, skipped } = readHtmlSettings(data.settings);
    return {
      ok: true,
      source: data.app === 'time-card' ? 'html-data' : 'html-backup',
      ...days,
      settings,
      skippedSettings: skipped,
    };
  }

  return { ok: false, message: NOT_A_BACKUP };
}
