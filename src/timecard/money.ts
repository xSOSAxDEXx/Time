/**
 * Take-home pay, bills and driving (CLAUDE.md §3.12–3.13). Pure functions,
 * like pay.ts. Everything here is an estimate from the rates in Settings:
 * not a pay stub and not tax advice.
 *
 * For each month:
 * - Gross = the pay estimate for the days in it (pay.ts). Days of the pay
 *   summary's year before the first logged day get its gross pay instead,
 *   spread evenly from 1 January to the day it runs to.
 * - Taxes are a % of pay, or a fixed amount per paycheck or month (spread
 *   like the deductions below).
 * - Before-tax deductions lower the pay income tax is worked out on; health
 *   ones (not retirement) also lower the pay Social Security + Medicare is on.
 * - Take-home = gross − taxes − every deduction.
 * - Money accounts (owner request, 2 Dec 2026): each paycheck's take-home
 *   is split between accounts (dollars, a % of take-home, or the rest).
 *   That's only where the money goes, so it isn't taken off left over,
 *   except for accounts marked as savings or investment: Saved = what goes
 *   into those.
 * - Spending = purchases typed in or read from a card statement, for the
 *   same days (spending.ts); refunds come off.
 * - Gas (owner request, 2 Dec 2026): what the card statements show for Gas
 *   when there is any, since that's what was really spent; otherwise the
 *   estimate from miles. The work part (daily commute on each day with a
 *   start time, plus logged work drives) is always worked out from the
 *   miles, MPG and gas price, so it can be told apart from the rest.
 * - Expected spending (owner request, 2 Dec 2026): for days after the last
 *   purchase on an imported statement, each category's average over the
 *   last whole months the statements cover is counted for those days, so
 *   "left over" isn't a surprise when the next statement comes. Importing
 *   it replaces the expected amount with what was really spent.
 * - Bills paid on the card (owner request, 3 Dec 2026): already in the
 *   card purchases for the days a statement covers, so they only count for
 *   the days after, and come out of the expected spending for those days.
 * - Company 401(k) match: shown apart, never part of take-home.
 * - Left over = take-home − saved (savings and investment accounts only) − bills − gas − spending (other than gas). With a partner
 *   included, their take-home is added and their bills taken off too.
 * - Amounts per paycheck, week or year are spread evenly over the months.
 *   A month only partly covered (before the first logged day, or after
 *   today) gets that share of the fixed amounts, so the current month isn't
 *   charged a whole month of bills against half a month of pay.
 */
import type {
  Bill,
  Deduction,
  Driving,
  Finance,
  Partner,
  PaySchedule,
  PaySummary,
  Route,
  SavingsAccount,
  TaxKey,
} from '@/store/settings';

import { addDays, fromKey, toKey } from './dates';
import { formatMoney, rangePay, type PayRule } from './pay';
import { GAS, spendingBetween, type Purchase, type SpendingTotals } from './spending';
import { isEmptyEntry, type DateKey, type Entries, type Trip } from './types';

export const PAYCHECKS_PER_YEAR: Record<PaySchedule, number> = {
  weekly: 52,
  biweekly: 26,
  semimonthly: 24,
  monthly: 12,
};

const PER_YEAR: Record<Bill['per'], number> = { week: 52, month: 12, year: 1 };

/** A fixed deduction or bill, per month. */
export function perMonth(
  amount: number,
  unit: Deduction['unit'] | Bill['per'],
  schedule: PaySchedule,
): number {
  if (unit === 'percent') return 0;
  if (unit === 'paycheck') return (amount * PAYCHECKS_PER_YEAR[schedule]) / 12;
  return (amount * PER_YEAR[unit]) / 12;
}

// ---------- driving ----------

const samePair = (r: Route, from: string, to: string) =>
  (r.from === from && r.to === to) || (r.from === to && r.to === from);

/** The saved route between two places (either way round), if there is one. */
export function findRoute(routes: Route[], from: string, to: string): Route | undefined {
  return routes.find((r) => samePair(r, from, to));
}

/** A trip's miles: its own, or its route's. Null when neither is known. */
export function tripMiles(trip: Trip, routes: Route[]): number | null {
  return trip.miles ?? findRoute(routes, trip.from, trip.to)?.miles ?? null;
}

export type DrivingTotals = {
  trips: number;
  /** Miles of logged trips (not the commute). */
  miles: number;
  /** Daily commute miles: the commute for each day with a start time. */
  commuteMiles: number;
  /** Days with a start time (days the commute counts). */
  commuteDays: number;
  /** Trips with no miles yet (no route saved). */
  unknownTrips: number;
  /** Gas for the trips and the commute. Null when MPG or gas price isn't set. */
  gas: number | null;
  /** For the trips only. Null when no reimbursement rate is set. */
  reimbursement: number | null;
};

/** Trips, miles, commute, gas and reimbursement for the days from `from` to `to`. */
export function drivingTotals(
  entries: Entries,
  from: DateKey,
  to: DateKey,
  driving: Driving,
): DrivingTotals {
  let trips = 0;
  let miles = 0;
  let unknownTrips = 0;
  let commuteDays = 0;
  for (const e of Object.values(entries)) {
    if (e.date < from || e.date > to) continue;
    // A day you clocked in is a day you drove to work (remote-only days,
    // time off and holidays have no start time).
    if (e.start) commuteDays++;
    for (const t of e.trips ?? []) {
      trips++;
      const m = tripMiles(t, driving.routes);
      if (m == null) unknownTrips++;
      else miles += m;
    }
  }
  const commuteMiles = (driving.commuteMiles ?? 0) * commuteDays;
  const { gas } = driveCosts(miles + commuteMiles, driving);
  const { reimbursement } = driveCosts(miles, driving);
  return { trips, miles, commuteMiles, commuteDays, unknownTrips, gas, reimbursement };
}

/** Gas and reimbursement for a number of miles. */
export function driveCosts(
  miles: number,
  driving: Driving,
): { gas: number | null; reimbursement: number | null } {
  const { mpg, gasPrice, reimbursePerMile } = driving;
  return {
    gas: mpg && gasPrice != null ? (miles / mpg) * gasPrice : null,
    reimbursement: reimbursePerMile != null ? miles * reimbursePerMile : null,
  };
}

// ---------- money ----------

export type Money = {
  gross: number;
  /** Hours paid (worked and paid time off) and hours not paid (salary cap). */
  paidHours: number;
  unpaidHours: number;
  federal: number;
  state: number;
  local: number;
  fica: number;
  taxes: number;
  /** Every paycheck deduction, before and after tax. */
  deductions: number;
  takeHome: number;
  /** Put into accounts marked as savings or investment (taken off left over). */
  saved: number;
  /** The part of `gross` from the pay summary, for days before the first logged one. */
  summaryGross: number;
  bills: number;
  /**
   * The part of `bills` paid on the card: only for days no statement covers
   * (the card purchases already count the rest).
   */
  cardBills: number;
  /** Expected spending left out because the card bills cover those days. */
  expectedLess: number;
  /** Gas taken off: the card's gas when there is any, else the estimate from miles. */
  gas: number;
  /** Gas on card statements and purchases (the Gas category). */
  cardGas: number;
  /** Gas estimated from miles, MPG and gas price: all driving logged. */
  gasEstimate: number;
  /** The work part of the estimate: the daily commute, and logged work drives. */
  commuteGas: number;
  tripGas: number;
  /** Purchases outside the bills, other than gas (refunds taken off), expected included. */
  spending: number;
  /** The expected part of `spending`, and of the gas, for days no statement covers yet. */
  expected: number;
  expectedGas: number;
  /** The company's 401(k) match: not part of take-home. */
  match: number;
  /** Your own retirement deductions (part of `deductions`). */
  retirement: number;
  /** A partner's take-home and bills (0 unless they're included). */
  partnerTakeHome: number;
  partnerBills: number;
  /** Take-home (+ partner's) − saved − bills (+ partner's) − gas − spending. Can be negative. */
  leftOver: number;
  /** Months counted (a part month is its share), for amounts per paycheck. */
  months: number;
  /**
   * Each line behind the totals: `ded:<id>`, `bill:<id>` (counted),
   * `oncard:<id>` (a card bill's part in the card purchases), `pbill:<id>`,
   * `save:<id>`, `spend:<category>` (bought) and `expect:<category>`
   * (expected, gas included), in dollars.
   */
  items: Record<string, number>;
};

export const NO_MONEY: Money = {
  gross: 0,
  paidHours: 0,
  unpaidHours: 0,
  federal: 0,
  state: 0,
  local: 0,
  fica: 0,
  taxes: 0,
  deductions: 0,
  takeHome: 0,
  saved: 0,
  summaryGross: 0,
  bills: 0,
  cardBills: 0,
  expectedLess: 0,
  gas: 0,
  cardGas: 0,
  gasEstimate: 0,
  commuteGas: 0,
  tripGas: 0,
  spending: 0,
  expected: 0,
  expectedGas: 0,
  match: 0,
  retirement: 0,
  partnerTakeHome: 0,
  partnerBills: 0,
  leftOver: 0,
  months: 0,
  items: {},
};

type MoneyNumber = Exclude<keyof Money, 'items'>;

export function addMoney(a: Money, b: Money): Money {
  const out = { ...NO_MONEY, items: { ...a.items } };
  for (const k of Object.keys(NO_MONEY) as (keyof Money)[]) {
    if (k !== 'items') out[k as MoneyNumber] = a[k as MoneyNumber] + b[k as MoneyNumber];
  }
  for (const [k, n] of Object.entries(b.items)) out.items[k] = (out.items[k] ?? 0) + n;
  return out;
}

/**
 * What one account gets from pay with this take-home, for `share` of a
 * month. An account taking the rest gets nothing here: see `deposits`.
 */
export function savingsDeposit(
  account: SavingsAccount,
  takeHome: number,
  schedule: PaySchedule,
  share = 1,
): number {
  if (account.unit === 'rest') return 0;
  return account.unit === 'percent'
    ? (Math.max(0, takeHome) * account.amount) / 100
    : perMonth(account.amount, 'paycheck', schedule) * share;
}

/**
 * What goes into each account from this take-home: the dollar and %
 * amounts first, then what's left of it split evenly between the accounts
 * taking the rest.
 */
export function deposits(
  accounts: SavingsAccount[],
  takeHome: number,
  schedule: PaySchedule,
  share = 1,
): Record<string, number> {
  const out: Record<string, number> = {};
  let set = 0;
  for (const a of accounts) {
    out[a.id] = savingsDeposit(a, takeHome, schedule, share);
    set += out[a.id];
  }
  const rest = accounts.filter((a) => a.unit === 'rest');
  const each = rest.length ? Math.max(0, takeHome - set) / rest.length : 0;
  for (const a of rest) out[a.id] = each;
  return out;
}

/**
 * The pay summary's gross pay for the days from `from` to `to` that are in
 * its year, up to the day it runs to, and before `firstLogged` (days with
 * hours logged are paid from those): spread evenly from 1 January.
 */
export function summaryGrossBetween(
  summary: PaySummary | null | undefined,
  from: DateKey,
  to: DateKey,
  firstLogged: DateKey | undefined,
): number {
  if (!summary || summary.gross <= 0) return 0;
  const yearStart = `${summary.asOf.slice(0, 4)}-01-01`;
  const start = from > yearStart ? from : yearStart;
  let end = to < summary.asOf ? to : summary.asOf;
  if (firstLogged && addDays(firstLogged, -1) < end) end = addDays(firstLogged, -1);
  if (start > end) return 0;
  const perDay = summary.gross / (dayCount(yearStart, summary.asOf) || 1);
  return perDay * dayCount(start, end);
}

/** Days from `from` to `to`, both counted. */
const dayCount = (from: DateKey, to: DateKey) =>
  Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / 86_400_000) + 1;

/** Take-home per paycheck, on average. Null when nothing was counted. */
export function perPaycheck(m: Money, schedule: PaySchedule): number | null {
  const paychecks = (m.months * PAYCHECKS_PER_YEAR[schedule]) / 12;
  return paychecks > 0.05 ? m.takeHome / paychecks : null;
}

/**
 * Taxes, deductions and what's left from `gross` pay. `share` is the part
 * of a month this covers (0–1), for the fixed amounts; `gas` is the gas
 * cost for the same days, and `spent` the purchases. A partner who's
 * included adds their take-home and bills, for that share of the month too.
 */
export function moneyFrom(
  gross: number,
  finance: Finance,
  share = 1,
  gas = 0,
  partner?: Partner,
  spent?: SpendingTotals,
  /** Expected spending by category for days no statement covers yet. */
  expected: Record<string, number> = {},
  /** The part of a month no statement covers, for bills paid on the card. */
  cardShare = share,
): Money {
  const items: Record<string, number> = {};
  const amount = (d: Deduction) =>
    d.unit === 'percent'
      ? (gross * d.amount) / 100
      : perMonth(d.amount, d.unit, finance.paySchedule) * share;
  let deductions = 0;
  let retirement = 0;
  let beforeIncomeTax = 0;
  let beforeFica = 0;
  for (const d of finance.deductions) {
    const a = amount(d);
    items[`ded:${d.id}`] = a;
    deductions += a;
    if (d.kind === 'retirement') retirement += a;
    if (d.pretax) {
      beforeIncomeTax += a;
      if (d.kind !== 'retirement') beforeFica += a;
    }
  }
  const taxable = Math.max(0, gross - beforeIncomeTax);
  const units = finance.taxUnits ?? {};
  // A % of the pay it's on, or a fixed amount spread like the deductions.
  const tax = (key: TaxKey, value: number, on: number) => {
    const unit = units[key] ?? 'percent';
    return unit === 'percent'
      ? (on * value) / 100
      : perMonth(value, unit, finance.paySchedule) * share;
  };
  const federal = tax('federal', finance.federalPct, taxable);
  const state = tax('state', finance.statePct, taxable);
  const local = tax('local', finance.localPct, taxable);
  const fica = tax('fica', finance.ficaPct, Math.max(0, gross - beforeFica));
  const taxes = federal + state + local + fica;
  const takeHome = gross - taxes - deductions;
  // Only deposits into savings or investment accounts count as money gone.
  let saved = 0;
  const into = deposits(finance.savings ?? [], takeHome, finance.paySchedule, share);
  for (const a of finance.savings ?? []) {
    items[`save:${a.id}`] = into[a.id];
    if (a.saved) saved += into[a.id];
  }
  // A bill paid on the card is in the card purchases for the days a
  // statement covers, so it only counts for the days after.
  let bills = 0;
  let cardBills = 0;
  for (const b of finance.bills) {
    const monthly = perMonth(b.amount, b.per, 'monthly');
    const n = monthly * (b.card ? cardShare : share);
    items[`bill:${b.id}`] = n;
    bills += n;
    if (b.card) {
      cardBills += n;
      items[`oncard:${b.id}`] = Math.max(0, monthly * share - n);
    }
  }
  const withPartner = !!partner?.enabled;
  const partnerTakeHome = withPartner
    ? perMonth(partner.takeHome, 'paycheck', partner.paySchedule) * share
    : 0;
  let partnerBills = 0;
  if (withPartner) {
    for (const b of partner.bills) {
      const n = perMonth(b.amount, b.per, 'monthly') * share;
      items[`pbill:${b.id}`] = n;
      partnerBills += n;
    }
  }
  // Card gas is shown under Gas, not with the rest of the spending.
  let cardGas = 0;
  for (const [category, n] of spent?.byCategory ?? []) {
    if (category === GAS) cardGas = n;
    else items[`spend:${category}`] = n;
  }
  let expectedOther = 0;
  for (const [category, n] of Object.entries(expected)) {
    if (n > 0 && category !== GAS) expectedOther += n;
  }
  // The expected spending already includes the card bills (they're on the
  // statements it averages), so they come out of it: spread over the
  // categories, never below nothing.
  const expectedLess = Math.min(cardBills, expectedOther);
  const keep = expectedOther > 0 ? (expectedOther - expectedLess) / expectedOther : 1;
  for (const [category, n] of Object.entries(expected)) {
    if (n <= 0) continue;
    items[`expect:${category}`] = category === GAS ? n : n * keep;
  }
  expectedOther -= expectedLess;
  const expectedGas = Math.max(0, expected[GAS] ?? 0);
  const spending = (spent?.total ?? 0) - cardGas + expectedOther;
  // Card gas (bought and expected) when there is any; else the estimate from miles.
  const gasOff = cardGas + expectedGas > 0 ? cardGas + expectedGas : gas;
  const match =
    finance.matchUnit === 'percent' || !finance.matchUnit
      ? (gross * (finance.match ?? 0)) / 100
      : perMonth(finance.match, finance.matchUnit, finance.paySchedule) * share;
  return {
    gross,
    paidHours: 0,
    unpaidHours: 0,
    federal,
    state,
    local,
    fica,
    taxes,
    deductions,
    takeHome,
    saved,
    summaryGross: 0,
    bills,
    cardBills,
    expectedLess,
    gas: gasOff,
    cardGas,
    gasEstimate: gas,
    commuteGas: 0,
    tripGas: 0,
    spending,
    expected: expectedOther,
    expectedGas,
    match,
    retirement,
    partnerTakeHome,
    partnerBills,
    leftOver: takeHome + partnerTakeHome - saved - bills - partnerBills - gasOff - spending,
    months: share,
    items,
  };
}

/** The first day with anything logged (counted holidays don't count). */
export function firstLoggedDay(entries: Entries): DateKey | undefined {
  let first: DateKey | undefined;
  for (const e of Object.values(entries)) {
    if (!e.holiday && !isEmptyEntry(e) && (!first || e.date < first)) first = e.date;
  }
  return first;
}

export type MonthMoney = {
  /** "2026-03". */
  month: string;
  first: DateKey;
  last: DateKey;
  /** Null for months with nothing to count (before anything was logged, or still to come). */
  money: Money | null;
  driving: DrivingTotals | null;
  /** The part of the month counted (0–1). */
  share: number;
};

const daysIn = (year: number, month0: number) => new Date(year, month0 + 1, 0).getDate();

/**
 * Each month of `year`. Days before the first logged one, and after
 * `today`, aren't counted. `entries` should include counted holidays and
 * cover whole weeks either side of the year (for overtime).
 */
export function yearMoney(
  entries: Entries,
  year: number,
  today: DateKey,
  rule: PayRule,
  finance: Finance,
  driving: Driving,
  /** The first day anything was logged at all (defaults to the first in `entries`). */
  firstLogged: DateKey | undefined = firstLoggedDay(entries),
  partner?: Partner,
  purchases: Purchase[] = [],
): MonthMoney[] {
  const expect = expectedSpending(purchases);
  // A pay summary for this year covers it from 1 January, up to the day it
  // runs to when nothing's logged.
  const summary = finance.paySummary?.asOf.startsWith(`${year}-`) ? finance.paySummary : null;
  const yearStart = `${year}-01-01`;
  const start = summary && (!firstLogged || firstLogged > yearStart) ? yearStart : firstLogged;
  const end = firstLogged || !summary ? today : summary.asOf < today ? summary.asOf : today;
  return Array.from({ length: 12 }, (_, m) => {
    const first = toKey(new Date(year, m, 1));
    const last = toKey(new Date(year, m, daysIn(year, m)));
    const month = first.slice(0, 7);
    const from = start && start > first ? start : first;
    const to = end < last ? end : last;
    if (!start || from > to) return { month, first, last, money: null, driving: null, share: 0 };
    const counted = Math.round(
      (fromKey(addDays(to, 1)).getTime() - fromKey(from).getTime()) / 86_400_000,
    );
    const share = counted / daysIn(year, m);
    const { money, driving: drive } = periodMoney(
      entries,
      from,
      to,
      share,
      rule,
      finance,
      driving,
      partner,
      purchases,
      expect,
      summaryGrossBetween(summary, from, to, firstLogged),
    );
    return { month, first, last, money, driving: drive, share };
  });
}

/** Pay, what comes off it, driving and spending for the days from `from` to `to`. */
export function periodMoney(
  entries: Entries,
  from: DateKey,
  to: DateKey,
  share: number,
  rule: PayRule,
  finance: Finance,
  driving: Driving,
  partner?: Partner,
  purchases: Purchase[] = [],
  expect: ExpectedSpending | null = null,
  /** Gross pay from the pay summary, for days before the first logged one. */
  fromSummary = 0,
): { money: Money; driving: DrivingTotals } {
  const pay = rangePay(entries, from, to, rule);
  const drive = drivingTotals(entries, from, to, driving);
  const uncovered = daysNoStatement(purchases, from, to);
  const money = moneyFrom(
    pay.total + fromSummary,
    finance,
    share,
    drive.gas ?? 0,
    partner,
    spendingBetween(purchases, from, to),
    expectedBetween(expect, from, to),
    (share * uncovered) / dayCount(from, to),
  );
  money.paidHours = pay.regularHours + pay.overtimeHours + pay.paidTimeOffHours;
  money.commuteGas = driveCosts(drive.commuteMiles, driving).gas ?? 0;
  money.tripGas = driveCosts(drive.miles, driving).gas ?? 0;
  money.unpaidHours = pay.unpaidHours;
  money.summaryGross = fromSummary;
  return { money, driving: drive };
}

/**
 * How many days from `from` to `to` come after the last purchase on an
 * imported statement (all of them with no statement).
 */
export function daysNoStatement(purchases: Purchase[], from: DateKey, to: DateKey): number {
  let through = '';
  for (const p of purchases) if (p.source === 'statement' && p.date > through) through = p.date;
  const start = through && through >= from ? addDays(through, 1) : from;
  return start > to ? 0 : dayCount(start, to);
}

export type ExpectedSpending = {
  /** The last day an imported statement has a purchase on. */
  through: DateKey;
  /** Whole months averaged. */
  months: number;
  /** Each category's average a month (refunds taken off). */
  perMonth: Record<string, number>;
};

/** How many whole months back the expected spending averages. */
export const EXPECT_MONTHS = 6;

/**
 * What a month usually costs in each category, from the last whole months
 * (up to six) that imported statements cover. Null with no statement, or no
 * whole month yet. Purchases typed in by hand count in those months, but
 * don't move `through`.
 */
export function expectedSpending(purchases: Purchase[]): ExpectedSpending | null {
  let through = '';
  let start = '';
  for (const p of purchases) {
    if (p.source !== 'statement') continue;
    if (p.date > through) through = p.date;
    if (!start || p.date < start) start = p.date;
  }
  if (!through) return null;
  const t = fromKey(through);
  // The last whole month covered: this one if `through` is its last day.
  const y = t.getFullYear();
  let m = t.getMonth() - (t.getDate() === daysIn(y, t.getMonth()) ? 0 : 1);
  const totals: Record<string, number> = {};
  let months = 0;
  for (let i = 0; i < EXPECT_MONTHS; i++, m--) {
    const first = toKey(new Date(y, m, 1));
    // A month the statements start partway through (more than 5 days in) isn't whole.
    if (start > addDays(first, 5)) break;
    const last = toKey(new Date(y, m + 1, 0));
    const spent = spendingBetween(purchases, first, last);
    if (!spent.count) continue;
    months++;
    for (const [c, n] of spent.byCategory) totals[c] = (totals[c] ?? 0) + n;
  }
  if (!months) return null;
  const perMonth: Record<string, number> = {};
  for (const [c, n] of Object.entries(totals)) if (n > 0) perMonth[c] = n / months;
  return { through, months, perMonth };
}

/**
 * The expected spending for the days from `from` to `to` (within one month)
 * that come after `expect.through`: each category's monthly average times
 * those days' share of the month.
 */
export function expectedBetween(
  expect: ExpectedSpending | null,
  from: DateKey,
  to: DateKey,
): Record<string, number> {
  if (!expect) return {};
  const start = expect.through >= from ? addDays(expect.through, 1) : from;
  if (start > to) return {};
  const days = Math.round((fromKey(to).getTime() - fromKey(start).getTime()) / 86_400_000) + 1;
  const f = fromKey(from);
  const part = days / daysIn(f.getFullYear(), f.getMonth());
  const out: Record<string, number> = {};
  for (const [c, n] of Object.entries(expect.perMonth)) out[c] = n * part;
  return out;
}

/** Rates worked out from a pay summary, as % (two decimals). Null when it can't be told. */
export type SummaryRates = {
  hourlyRate: number | null;
  federalPct: number;
  statePct: number;
  localPct: number;
  ficaPct: number | null;
  retirementPct: number;
  matchPct: number;
};

const pct2 = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 10_000) / 100 : 0;

/**
 * The rates in Settings that would give a pay summary's totals: income
 * taxes as a % of pay after before-tax deductions, Social Security +
 * Medicare as a % of pay after before-tax health ones (retirement doesn't
 * lower them), the 401(k) and match as a % of gross pay.
 */
export function ratesFromSummary(s: PaySummary): SummaryRates {
  const taxable = s.gross - s.retirement - s.otherPretax;
  const ficaPay = s.gross - s.otherPretax;
  return {
    hourlyRate:
      s.rate > 0
        ? s.rate
        : s.hours > 0 && s.regularPay > 0
          ? Math.round((s.regularPay / s.hours) * 100) / 100
          : null,
    federalPct: pct2(s.federal, taxable),
    statePct: pct2(s.state, taxable),
    localPct: pct2(s.local, taxable),
    ficaPct:
      s.socialSecurity + s.medicare > 0 ? pct2(s.socialSecurity + s.medicare, ficaPay) : null,
    retirementPct: pct2(s.retirement, s.gross),
    matchPct: pct2(s.match, s.gross),
  };
}

/**
 * Finance settings with the rates from a pay summary filled in: the income
 * taxes and Social Security + Medicare as a % of pay, the before-tax 401(k)
 * (the first one, else a new "401(k)") as a % of pay, and the match when
 * the summary has one. The summary itself is kept too. Other deductions
 * are left as they are: a summary's total can't say what each one is.
 */
export function financeFromSummary(finance: Finance, s: PaySummary, newId: () => string): Finance {
  const r = ratesFromSummary(s);
  const taxUnits = { ...finance.taxUnits };
  for (const k of ['federal', 'state', 'local', 'fica'] as const) delete taxUnits[k];
  let deductions = finance.deductions;
  if (s.retirement > 0) {
    const i = deductions.findIndex((d) => d.kind === 'retirement' && d.pretax);
    const k401 = { amount: r.retirementPct, unit: 'percent' as const };
    deductions =
      i >= 0
        ? deductions.map((d, j) => (j === i ? { ...d, ...k401 } : d))
        : [
            ...deductions,
            { id: newId(), name: '401(k)', kind: 'retirement', pretax: true, ...k401 },
          ];
  }
  return {
    ...finance,
    federalPct: r.federalPct,
    statePct: r.statePct,
    localPct: r.localPct,
    ficaPct: r.ficaPct ?? finance.ficaPct,
    taxUnits,
    deductions,
    ...(s.match > 0 ? { match: r.matchPct, matchUnit: 'percent' as const } : {}),
    paySummary: s,
  };
}

/** A pay summary's totals: taxes, deductions and take-home. */
export function summaryTotals(s: PaySummary) {
  const taxes = s.federal + s.state + s.local + s.socialSecurity + s.medicare;
  const deductions = s.retirement + s.otherPretax + s.afterTax;
  return {
    taxes,
    deductions,
    takeHome: s.gross - taxes - deductions,
    into401k: s.retirement + s.match,
  };
}

export type AccountNow = {
  account: SavingsAccount;
  /** Estimated deposits since the balance was entered. */
  added: number;
  /** Bills paid from it since then (each bill's monthly cost, spread evenly). */
  billsPaid: number;
  /** Card purchases since then (refunds taken off), when the card is paid from it. */
  cardPaid: number;
  /** Bills and card together. */
  paid: number;
  /** The entered balance plus those deposits, less what was paid from it. */
  balance: number;
};

/**
 * Each savings account's estimated balance today: the balance entered on
 * its day, plus what the pay logged since then would have put in (spread
 * evenly, not on the actual paydays), less the bills paid from it since
 * (spread evenly too) and, for the account the card is paid from, the card
 * purchases since. `entries` should cover from the earliest balance day,
 * with counted holidays; days before `firstLogged` are paid from the pay
 * summary.
 */
export function accountsNow(
  accounts: SavingsAccount[],
  entries: Entries,
  today: DateKey,
  rule: PayRule,
  finance: Finance,
  purchases: Purchase[] = [],
  firstLogged: DateKey | undefined = firstLoggedDay(entries),
): AccountNow[] {
  return accounts.map((account) => {
    const from = addDays(account.asOf, 1);
    if (from > today)
      return { account, added: 0, billsPaid: 0, cardPaid: 0, paid: 0, balance: account.balance };
    const share = (dayCount(from, today) * 12) / 365.25;
    const gross =
      rangePay(entries, from, today, rule).total +
      summaryGrossBetween(finance.paySummary, from, today, firstLogged);
    const m = moneyFrom(gross, finance, share);
    const added = m.items[`save:${account.id}`] ?? 0;
    // A bill on the card is paid with the card purchases, not on its own.
    const billsPaid = finance.bills
      .filter((b) => b.from === account.id && !b.card)
      .reduce((sum, b) => sum + perMonth(b.amount, b.per, 'monthly') * share, 0);
    const cardPaid =
      finance.cardFrom === account.id ? spendingBetween(purchases, from, today).total : 0;
    const paid = billsPaid + cardPaid;
    return { account, added, billsPaid, cardPaid, paid, balance: account.balance + added - paid };
  });
}

/** The year's totals from its months. */
export function totalMoney(months: MonthMoney[]): { money: Money; driving: DrivingTotals } {
  let money = NO_MONEY;
  const driving: DrivingTotals = {
    trips: 0,
    miles: 0,
    commuteMiles: 0,
    commuteDays: 0,
    unknownTrips: 0,
    gas: null,
    reimbursement: null,
  };
  for (const m of months) {
    if (m.money) money = addMoney(money, m.money);
    if (m.driving) {
      driving.trips += m.driving.trips;
      driving.miles += m.driving.miles;
      driving.commuteMiles += m.driving.commuteMiles;
      driving.commuteDays += m.driving.commuteDays;
      driving.unknownTrips += m.driving.unknownTrips;
      if (m.driving.gas != null) driving.gas = (driving.gas ?? 0) + m.driving.gas;
      if (m.driving.reimbursement != null)
        driving.reimbursement = (driving.reimbursement ?? 0) + m.driving.reimbursement;
    }
  }
  return { money, driving };
}

/** The note that goes with these numbers. */
export const MONEY_NOTE =
  'Estimates from your hours and the rates in Settings. Not a pay stub or tax advice.';

/** "1,234.5 mi". */
export function formatMiles(miles: number): string {
  const tenths = Math.round(miles * 10);
  const whole = String(Math.floor(tenths / 10)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${whole}${tenths % 10 ? `.${tenths % 10}` : ''} mi`;
}

/** "$51,513": whole dollars, for headline numbers (breakdowns keep the cents). */
export function formatDollars(amount: number): string {
  return formatMoney(Math.round(amount)).replace(/\.00$/, '');
}
